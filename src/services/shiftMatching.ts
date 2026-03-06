import { db } from '@/lib/db';

// Shift Matching Engine
// When employee submits time entry:
// 1. Find shifts within ±24 hours
// 2. Sort by closest start time
// 3. Compare planned vs actual minutes
// 4. Apply status based on difference

export interface ShiftMatchResult {
  shiftId: string | null;
  plannedMinutes: number | null;
  differenceMinutes: number | null;
  employeeHourlyRate: number | null;
  status: 'matched' | 'minor_diff' | 'major_diff' | 'unassigned';
}

export async function findMatchingShift(
  employeeId: string,
  contractId: string,
  actualStart: Date,
  workedMinutes: number
): Promise<ShiftMatchResult> {
  // Find shifts within ±24 hours of the actual start time
  const twentyFourHoursAgo = new Date(actualStart.getTime() - 24 * 60 * 60 * 1000);
  const twentyFourHoursLater = new Date(actualStart.getTime() + 24 * 60 * 60 * 1000);

  const candidateShifts = await db.plannedShift.findMany({
    where: {
      employeeId,
      contractId,
      plannedStart: {
        gte: twentyFourHoursAgo,
        lte: twentyFourHoursLater,
      },
      timeEntry: null, // Not already linked to a time entry
    },
    orderBy: {
      plannedStart: 'asc',
    },
  });

  if (candidateShifts.length === 0) {
    return {
      shiftId: null,
      plannedMinutes: null,
      differenceMinutes: null,
      employeeHourlyRate: null,
      status: 'unassigned',
    };
  }

  // Find the closest shift by start time
  let closestShift = candidateShifts[0];
  let minTimeDiff = Math.abs(actualStart.getTime() - closestShift.plannedStart.getTime());

  for (const shift of candidateShifts) {
    const timeDiff = Math.abs(actualStart.getTime() - shift.plannedStart.getTime());
    if (timeDiff < minTimeDiff) {
      minTimeDiff = timeDiff;
      closestShift = shift;
    }
  }

  // Calculate difference between worked and planned minutes
  const plannedMinutes = closestShift.plannedMinutes;
  const differenceMinutes = workedMinutes - plannedMinutes;

  // Determine status based on difference
  let status: 'matched' | 'minor_diff' | 'major_diff';
  const absDifference = Math.abs(differenceMinutes);

  if (absDifference <= 10) {
    status = 'matched';
  } else if (absDifference <= 60) {
    status = 'minor_diff';
  } else {
    status = 'major_diff';
  }

  return {
    shiftId: closestShift.id,
    plannedMinutes,
    differenceMinutes,
    employeeHourlyRate: closestShift.employeeHourlyRate,
    status,
  };
}

// Contract Hours Engine
// When a time entry is saved:
// 1. Add worked hours to contract consumed hours
// 2. Update remaining hours
// 3. Update status if needed

export async function updateContractHours(
  contractId: string,
  workedHoursDecimal: number
): Promise<void> {
  const contract = await db.contract.findUnique({
    where: { id: contractId },
  });

  if (!contract) return;

  const newConsumedHours = contract.consumedHours + workedHoursDecimal;
  const remainingHours = contract.totalContractedHours - newConsumedHours;

  let status = 'active';
  if (newConsumedHours > contract.totalContractedHours) {
    status = 'over_consumed';
  } else if (Math.abs(newConsumedHours - contract.totalContractedHours) < 0.01) {
    status = 'completed';
  }

  await db.contract.update({
    where: { id: contractId },
    data: {
      consumedHours: newConsumedHours,
      remainingHours,
      status,
    },
  });
}

// Reverse contract hours when time entry is deleted
export async function reverseContractHours(
  contractId: string,
  workedHoursDecimal: number
): Promise<void> {
  const contract = await db.contract.findUnique({
    where: { id: contractId },
  });

  if (!contract) return;

  const newConsumedHours = Math.max(0, contract.consumedHours - workedHoursDecimal);
  const remainingHours = contract.totalContractedHours - newConsumedHours;

  let status = 'active';
  if (newConsumedHours > contract.totalContractedHours) {
    status = 'over_consumed';
  } else if (Math.abs(newConsumedHours - contract.totalContractedHours) < 0.01) {
    status = 'completed';
  }

  await db.contract.update({
    where: { id: contractId },
    data: {
      consumedHours: newConsumedHours,
      remainingHours,
      status,
    },
  });
}

// Calculate time entry metrics
export function calculateTimeEntryMetrics(
  actualStart: Date,
  actualEnd: Date,
  breakMinutes: number,
  employeeHourlyRate: number,
  clientHourlyRate: number
): {
  workedMinutes: number;
  workedHoursDecimal: number;
  employeePayment: number;
  clientRevenueGenerated: number;
} {
  const workedMinutes = Math.floor(
    (actualEnd.getTime() - actualStart.getTime()) / 60000
  ) - breakMinutes;

  const workedHoursDecimal = workedMinutes / 60;
  const employeePayment = workedHoursDecimal * employeeHourlyRate;
  const clientRevenueGenerated = workedHoursDecimal * clientHourlyRate;

  return {
    workedMinutes,
    workedHoursDecimal,
    employeePayment,
    clientRevenueGenerated,
  };
}
