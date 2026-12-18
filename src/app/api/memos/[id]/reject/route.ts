import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { doc, getDoc, updateDoc, addDoc, collection } from 'firebase/firestore';
import { sendOwnerNotification, sendApproverNotifications } from '@/lib/memo-email';
import { getNextApprovalColumn, isOwnerSelfApprovalBlocked, findActionColumn } from '@/lib/approval-flow';
import { formatActionDate, formatActionTime } from '@/lib/datetime';
import { buildApprovalLog } from '@/lib/event-logs';
import { logApiError } from '@/lib/logger';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { approverId, approverName, comment } = await request.json();

    // Reject (Cancel) always requires a remark
    if (!comment?.trim()) {
      return NextResponse.json({ error: 'กรุณาระบุเหตุผลในการปฏิเสธ' }, { status: 400 });
    }

    const memoDoc = await getDoc(doc(db, 'memos', id));
    if (!memoDoc.exists()) {
      return NextResponse.json({ error: 'Memo not found' }, { status: 404 });
    }

    const memo = memoDoc.data()!;
    const now = new Date();

    if (memo.status !== 'new' && memo.status !== 'waiting') {
      return NextResponse.json({ error: 'Memo นี้ถูกปิดการอนุมัติแล้ว (สถานะ: ' + memo.status + ')' }, { status: 400 });
    }
    const deadline = memo.deadlineAt?.toDate ? memo.deadlineAt.toDate() : memo.deadlineAt ? new Date(memo.deadlineAt) : null;
    if (deadline && deadline.getTime() < now.getTime()) {
      return NextResponse.json({ error: 'เลยกำหนดเวลาอนุมัติของ Memo นี้แล้ว' }, { status: 400 });
    }

    const currentLevel = memo.approvalRoute?.[memo.currentApprovalIndex ?? 0];
    const formData = memo.formData || {};

    // A person may appear more than once in the chain (checker + approver);
    // findActionColumn skips columns they already signed.
    const approverColKey = findActionColumn(formData, approverId, approverName)?.key ?? null;

    if (!approverColKey) {
      return NextResponse.json({ error: 'คุณไม่มีสิทธิ์ปฏิเสธ memo นี้' }, { status: 403 });
    }

    // Sequential order guard: a later approver cannot reject before the
    // earlier checkers/approvers in the chain have acted.
    const nextColumn = getNextApprovalColumn(formData);
    if (!nextColumn || nextColumn.key !== approverColKey) {
      return NextResponse.json(
        { error: 'ยังไม่ถึงลำดับของคุณ กรุณารอผู้ตรวจสอบ/ผู้อนุมัติลำดับก่อนหน้าดำเนินการก่อน' },
        { status: 403 }
      );
    }

    // The creator may check their own memo but must never reject it.
    if (isOwnerSelfApprovalBlocked(memo, approverId, approverColKey)) {
      return NextResponse.json(
        { error: 'ผู้สร้าง Memo ไม่สามารถปฏิเสธ Memo ของตนเองได้ (ทำได้เฉพาะขั้นผู้ตรวจสอบ)' },
        { status: 403 }
      );
    }

    const updatedFormData = JSON.parse(JSON.stringify(formData));
    if (approverColKey) {      for (const fieldKey of Object.keys(updatedFormData)) {
        const fieldValue = updatedFormData[fieldKey];
        if (fieldValue && typeof fieldValue === 'object' && !Array.isArray(fieldValue)) {
          if (fieldValue[approverColKey]) {
            fieldValue[approverColKey].signed = false;
            fieldValue[approverColKey].action = 'reject';
            fieldValue[approverColKey].date = formatActionDate(now);
            fieldValue[approverColKey].time = formatActionTime(now);
          }
        }
      }
    }

    const approval = {
      level: currentLevel?.level ?? 0,
      approvalLevel: currentLevel?.approvalLevel ?? approverColKey,
      approverId,
      approverName,
      action: 'reject',
      comment,
      channel: 'web' as const,
      actedAt: now,
    };

    await updateDoc(doc(db, 'memos', id), {
      status: 'rejected',
      formData: updatedFormData,
      currentApprovalIndex: (memo.currentApprovalIndex || 0) + 1,
      currentApprovalLevel: null,
      approvals: [...(memo.approvals || []), approval],
      rejectionComment: comment.trim(),
      closedAt: now,
      updatedAt: now,
    });

    await addDoc(collection(db, 'notifications'), {
      userId: memo.ownerId,
      type: 'rejected',
      memoId: id,
      message: `Memo ของคุณถูกปฏิเสธ: ${memo.title}`,
      isRead: false,
      createdAt: now,
    });

    await addDoc(collection(db, 'eventLogs'), {
      userId: approverId,
      userName: approverName,
      ...buildApprovalLog({
        memoId: id,
        memoNumber: memo.memoNumber as string | undefined,
        memoTitle: memo.title as string,
        decision: 'reject',
        channel: 'web',
        comment,
      }),
      timestamp: now,
    });

    // Notify the memo owner by email (fire-and-forget safe: never throws)
    const baseUrl =
      request.headers.get('origin') ||
      `${request.headers.get('x-forwarded-proto') || 'https'}://${request.headers.get('host') || 'localhost:3000'}`;
    await sendOwnerNotification({
      memoId: id,
      actorId: approverId,
      actorName: approverName,
      action: 'reject',
      remark: comment.trim(),
      stepKey: approverColKey || undefined,
      baseUrl,
    });

    await sendApproverNotifications({
      memoId: id,
      actorId: approverId,
      actorName: approverName,
      action: 'reject',
      remark: comment.trim(),
      baseUrl,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    await logApiError('/api/memos/[id]/reject', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed' }, { status: 500 });
  }
}
