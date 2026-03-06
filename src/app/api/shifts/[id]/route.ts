import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

// GET /api/shifts/[id] - Get shift by ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const shift = await db.plannedShift.findUnique({
      where: { id },
      include: {
        contract: {
          select: {
            id: true,
            companyName: true,
            locationName: true,
            clientHourlyRate: true,
          },
        },
        employee: {
          select: {
            id: true,
            fullName: true,
            username: true,
          },
        },
        timeEntry: true,
      },
    });

    if (!shift) {
      return NextResponse.json({ error: 'Shift not found' }, { status: 404 });
    }

    // Employees can only see their own shifts
    if (!isAdmin(user) && shift.employeeId !== user.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ shift });
  } catch (error) {
    console.error('Get shift error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PUT /api/shifts/[id] - Update shift (admin only)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const {
      contractId,
      employeeId,
      plannedStart,
      plannedEnd,
      employeeHourlyRate,
      breakMinutes,
    } = body;

    const oldShift = await db.plannedShift.findUnique({
      where: { id },
    });

    if (!oldShift) {
      return NextResponse.json({ error: 'Shift not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};

    if (contractId) updateData.contractId = contractId;
    if (employeeId) updateData.employeeId = employeeId;
    if (employeeHourlyRate !== undefined) {
      updateData.employeeHourlyRate = parseFloat(employeeHourlyRate.toString());
    }
    if (breakMinutes !== undefined) updateData.breakMinutes = breakMinutes;

    if (plannedStart || plannedEnd || breakMinutes !== undefined) {
      const startDate = plannedStart ? new Date(plannedStart) : oldShift.plannedStart;
      const endDate = plannedEnd ? new Date(plannedEnd) : oldShift.plannedEnd;
      const breakMin = breakMinutes !== undefined ? breakMinutes : oldShift.breakMinutes;

      if (plannedStart) updateData.plannedStart = startDate;
      if (plannedEnd) updateData.plannedEnd = endDate;
      updateData.plannedMinutes = Math.floor((endDate.getTime() - startDate.getTime()) / 60000) - breakMin;
    }

    const updatedShift = await db.plannedShift.update({
      where: { id },
      data: updateData,
      include: {
        contract: {
          select: { companyName: true },
        },
        employee: {
          select: { fullName: true },
        },
      },
    });

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'update',
        entityType: 'PlannedShift',
        entityId: id,
        oldValue: JSON.stringify({
          plannedStart: oldShift.plannedStart,
          plannedEnd: oldShift.plannedEnd,
          plannedMinutes: oldShift.plannedMinutes,
          hourlyRate: oldShift.employeeHourlyRate,
        }),
        newValue: JSON.stringify({
          plannedStart: updatedShift.plannedStart,
          plannedEnd: updatedShift.plannedEnd,
          plannedMinutes: updatedShift.plannedMinutes,
          hourlyRate: updatedShift.employeeHourlyRate,
        }),
      },
    });

    return NextResponse.json({
      message: 'Shift updated successfully',
      shift: updatedShift,
    });
  } catch (error) {
    console.error('Update shift error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/shifts/[id] - Delete shift (admin only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;

    const shift = await db.plannedShift.findUnique({
      where: { id },
      include: { timeEntry: true },
    });

    if (!shift) {
      return NextResponse.json({ error: 'Shift not found' }, { status: 404 });
    }

    // Check if shift has a linked time entry
    if (shift.timeEntry) {
      return NextResponse.json(
        { error: 'Cannot delete shift with linked time entry' },
        { status: 400 }
      );
    }

    await db.plannedShift.delete({
      where: { id },
    });

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.userId,
        action: 'delete',
        entityType: 'PlannedShift',
        entityId: id,
        oldValue: JSON.stringify({
          plannedStart: shift.plannedStart,
          plannedEnd: shift.plannedEnd,
          plannedMinutes: shift.plannedMinutes,
          hourlyRate: shift.employeeHourlyRate,
        }),
      },
    });

    return NextResponse.json({ message: 'Shift deleted successfully' });
  } catch (error) {
    console.error('Delete shift error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
