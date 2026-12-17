import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { doc, getDoc, updateDoc, addDoc, collection } from 'firebase/firestore';

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const maybe = value as { toDate?: () => Date };
  if (typeof maybe.toDate === 'function') return maybe.toDate();
  const parsed = new Date(value as string | number);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = (await request.json()) as { days?: unknown; adminId?: unknown; adminName?: unknown };
    const days = Number(body.days);
    const adminId = typeof body.adminId === 'string' ? body.adminId : '';

    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return NextResponse.json(
        { ok: false, error: 'กรุณากำหนดจำนวนวันเป็นจำนวนเต็มระหว่าง 1–365 วัน' },
        { status: 400 }
      );
    }
    if (!adminId) {
      return NextResponse.json({ ok: false, error: 'ไม่พบผู้ดำเนินการ' }, { status: 400 });
    }

    const adminDoc = await getDoc(doc(db, 'users', adminId));
    if (!adminDoc.exists() || adminDoc.data()?.role !== 'admin') {
      return NextResponse.json(
        { ok: false, error: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ขยายเวลาได้' },
        { status: 403 }
      );
    }

    const memoDoc = await getDoc(doc(db, 'memos', id));
    if (!memoDoc.exists()) {
      return NextResponse.json({ ok: false, error: 'ไม่พบ Memo' }, { status: 404 });
    }
    const memo = memoDoc.data()!;
    const now = new Date();

    // Only overdue / auto-cancelled memos can be reopened. Drafts, approved,
    // rejected and memos cancelled before their deadline are not eligible.
    const deadline = toDate(memo.deadlineAt);
    const statusEligible = memo.status === 'new' || memo.status === 'waiting' || memo.status === 'cancel';
    const deadlinePassed = Boolean(deadline && deadline.getTime() < now.getTime());
    if (!statusEligible || !deadlinePassed) {
      return NextResponse.json(
        { ok: false, error: 'ขยายเวลาได้เฉพาะ Memo ที่เลยกำหนดเวลาแล้วหรือถูกยกเลิกอัตโนมัติเท่านั้น' },
        { status: 400 }
      );
    }

    const newDeadline = new Date(now.getTime() + days * 86400000);
    const approvalRoute = Array.isArray(memo.approvalRoute) ? memo.approvalRoute : [];
    const firstLevel = approvalRoute[0] as { approvalLevel?: string } | undefined;
    const adminName =
      (typeof body.adminName === 'string' && body.adminName) ||
      adminDoc.data()?.displayName ||
      'Admin';

    await updateDoc(doc(db, 'memos', id), {
      status: 'waiting',
      deadlineAt: newDeadline,
      deadlineOverride: true,
      extendedDays: days,
      closedAt: null,
      currentApprovalIndex: 0,
      currentApprovalLevel: firstLevel?.approvalLevel || null,
      waitingAt: memo.waitingAt || now,
      reopenedAt: now,
      reopenedBy: adminId,
      updatedAt: now,
    });

    await addDoc(collection(db, 'eventLogs'), {
      userId: adminId,
      userName: adminName,
      action: 'MEMO_REOPENED',
      details: `ขยายเวลาอนุมัติ Memo ${memo.memoNumber || id} ${days} วัน (Deadline ใหม่: ${newDeadline.toLocaleString('th-TH')})`,
      timestamp: now,
    });

    return NextResponse.json({
      ok: true,
      days,
      deadlineAt: newDeadline.toISOString(),
      message: `ขยายเวลา Memo ${memo.memoNumber || id} อีก ${days} วัน สำเร็จ`,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Failed' },
      { status: 500 }
    );
  }
}
