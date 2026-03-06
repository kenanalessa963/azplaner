import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Timezone helper - Europe/Berlin (UTC+1 or UTC+2 DST)
function getBerlinDate(date: Date): Date {
  return date;
}

// Helper to add days
function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

// Helper to set time
function setTime(date: Date, hours: number, minutes: number): Date {
  const result = new Date(date);
  result.setHours(hours, minutes, 0, 0);
  return result;
}

// Define hourly rates per shift type
const HOURLY_RATES = {
  morning: 16.0,    // Morning shift rate
  evening: 17.0,    // Evening shift rate (slightly higher)
  night: 20.0,      // Night shift rate (night bonus)
  weekend: 18.0,    // Weekend rate
};

async function main() {
  console.log('🌱 Starting seed...');

  // Clear existing data
  console.log('📦 Clearing existing data...');
  await prisma.session.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.plannedShift.deleteMany();
  await prisma.contract.deleteMany();
  await prisma.user.deleteMany();

  // Hash password for all users
  const hashedPassword = await bcrypt.hash('admin123', 10);
  const employeePassword = await bcrypt.hash('employee123', 10);

  // Create Admin User (no hourly rate - admins don't work shifts)
  console.log('👤 Creating admin user...');
  const admin = await prisma.user.create({
    data: {
      username: 'admin',
      passwordHash: hashedPassword,
      fullName: 'System Administrator',
      role: 'admin',
      isActive: true,
      lastLogin: new Date(),
    },
  });

  // Create 10 Employee Users (no fixed hourly rate - rate is per shift)
  console.log('👥 Creating employee users...');
  const employeeNames = [
    'John Schmidt',
    'Maria Müller',
    'Hans Weber',
    'Anna Fischer',
    'Klaus Wagner',
    'Petra Becker',
    'Thomas Hoffmann',
    'Lisa Schulz',
    'Martin Bauer',
    'Sandra Koch',
  ];

  const employees = await Promise.all(
    employeeNames.map((name, index) =>
      prisma.user.create({
        data: {
          username: `employee${index + 1}`,
          passwordHash: employeePassword,
          fullName: name,
          role: 'employee',
          isActive: true,
        },
      })
    )
  );

  console.log(`✅ Created ${employees.length} employees`);

  // Create 3 Contracts
  console.log('📄 Creating contracts...');
  const today = new Date();
  const contractStartDate = addDays(today, -60); // Start 60 days ago
  const contractEndDate = addDays(today, 120); // End in 120 days

  const contracts = await Promise.all([
    prisma.contract.create({
      data: {
        companyName: 'TechCorp GmbH',
        locationName: 'Berlin Hauptquartier',
        clientHourlyRate: 35.0,
        totalContractedHours: 2000,
        expectedTotalRevenue: 70000.0,
        consumedHours: 0,
        remainingHours: 2000.0,
        startDate: contractStartDate,
        endDate: contractEndDate,
        status: 'active',
        notes: 'IT security monitoring contract - 24/7 coverage required',
      },
    }),
    prisma.contract.create({
      data: {
        companyName: 'Industrial Park AG',
        locationName: 'München Werksgelände',
        clientHourlyRate: 32.0,
        totalContractedHours: 1500,
        expectedTotalRevenue: 48000.0,
        consumedHours: 0,
        remainingHours: 1500.0,
        startDate: contractStartDate,
        endDate: addDays(today, 90),
        status: 'active',
        notes: 'Industrial facility security - night shifts primarily',
      },
    }),
    prisma.contract.create({
      data: {
        companyName: 'Shopping Mall Center',
        locationName: 'Hamburg City Center',
        clientHourlyRate: 28.0,
        totalContractedHours: 1000,
        expectedTotalRevenue: 28000.0,
        consumedHours: 0,
        remainingHours: 1000.0,
        startDate: contractStartDate,
        endDate: addDays(today, 60),
        status: 'active',
        notes: 'Retail security - peak hours weekend coverage',
      },
    }),
  ]);

  console.log(`✅ Created ${contracts.length} contracts`);

  // Create Planned Shifts with hourly rates defined per shift
  console.log('📅 Creating planned shifts...');
  const plannedShifts: Awaited<ReturnType<typeof prisma.plannedShift.create>>[] = [];

  // Create shifts for the past 14 days and future 7 days
  for (let dayOffset = -14; dayOffset <= 7; dayOffset++) {
    const shiftDate = addDays(today, dayOffset);
    const isWeekend = shiftDate.getDay() === 0 || shiftDate.getDay() === 6;

    // Morning shift (6:00 - 14:00) - Rate: morning or weekend
    for (let i = 0; i < 2; i++) {
      const contract = contracts[i % contracts.length];
      const employee = employees[i % employees.length];
      if (!contract || !employee) continue;
      const plannedStart = setTime(shiftDate, 6, 0);
      const plannedEnd = setTime(shiftDate, 14, 0);
      const breakMinutes = 30;
      const plannedMinutes = 8 * 60 - breakMinutes; // 8 hours - 30 min break
      const hourlyRate = isWeekend ? HOURLY_RATES.weekend : HOURLY_RATES.morning;

      const shift = await prisma.plannedShift.create({
        data: {
          contractId: contract.id,
          employeeId: employee.id,
          plannedStart: getBerlinDate(plannedStart),
          plannedEnd: getBerlinDate(plannedEnd),
          employeeHourlyRate: hourlyRate,
          breakMinutes,
          plannedMinutes,
        },
      });
      plannedShifts.push(shift);
    }

    // Evening shift (14:00 - 22:00) - Rate: evening or weekend
    for (let i = 2; i < 4; i++) {
      const contract = contracts[i % contracts.length];
      const employee = employees[(i + 2) % employees.length];
      if (!contract || !employee) continue;
      const plannedStart = setTime(shiftDate, 14, 0);
      const plannedEnd = setTime(shiftDate, 22, 0);
      const breakMinutes = 30;
      const plannedMinutes = 8 * 60 - breakMinutes;
      const hourlyRate = isWeekend ? HOURLY_RATES.weekend : HOURLY_RATES.evening;

      const shift = await prisma.plannedShift.create({
        data: {
          contractId: contract.id,
          employeeId: employee.id,
          plannedStart: getBerlinDate(plannedStart),
          plannedEnd: getBerlinDate(plannedEnd),
          employeeHourlyRate: hourlyRate,
          breakMinutes,
          plannedMinutes,
        },
      });
      plannedShifts.push(shift);
    }

    // Night shift (22:00 - 6:00 next day) - Always night rate (highest)
    if (dayOffset < 7) { // Don't create night shifts for the last day
      const contract = contracts[0]; // TechCorp needs 24/7 coverage
      const employeeIndex = ((dayOffset + 10) % employees.length + employees.length) % employees.length;
      const employee = employees[employeeIndex];
      const plannedStart = setTime(shiftDate, 22, 0);
      const plannedEnd = setTime(addDays(shiftDate, 1), 6, 0);
      const breakMinutes = 30;
      const plannedMinutes = 8 * 60 - breakMinutes;

      const shift = await prisma.plannedShift.create({
        data: {
          contractId: contract.id,
          employeeId: employee.id,
          plannedStart: getBerlinDate(plannedStart),
          plannedEnd: getBerlinDate(plannedEnd),
          employeeHourlyRate: HOURLY_RATES.night, // Night shift has premium rate
          breakMinutes,
          plannedMinutes,
        },
      });
      plannedShifts.push(shift);
    }
  }

  console.log(`✅ Created ${plannedShifts.length} planned shifts`);

  // Create Time Entries (only for past shifts)
  console.log('⏱️ Creating time entries...');
  let timeEntriesCreated = 0;

  for (const shift of plannedShifts) {
    // Only create time entries for past shifts
    if (new Date(shift.plannedStart) < today) {
      // Random variation: some matches, some minor diffs, some major diffs
      const variation = Math.random();
      let actualStartOffset = 0;
      let actualEndOffset = 0;
      let extraBreak = 0;
      let status: string;

      if (variation < 0.6) {
        // 60% - matched (within 10 minutes)
        actualStartOffset = Math.floor(Math.random() * 10) - 5; // -5 to +5 minutes
        actualEndOffset = Math.floor(Math.random() * 10) - 5;
        status = 'matched';
      } else if (variation < 0.85) {
        // 25% - minor diff (10-60 minutes)
        actualStartOffset = Math.floor(Math.random() * 30) - 15; // -15 to +15 minutes
        actualEndOffset = Math.floor(Math.random() * 30) - 15;
        extraBreak = Math.floor(Math.random() * 15);
        status = 'minor_diff';
      } else {
        // 15% - major diff (>60 minutes)
        actualStartOffset = Math.floor(Math.random() * 90) - 45; // -45 to +45 minutes
        actualEndOffset = Math.floor(Math.random() * 90) - 45;
        extraBreak = Math.floor(Math.random() * 30);
        status = 'major_diff';
      }

      const actualStart = new Date(new Date(shift.plannedStart).getTime() + actualStartOffset * 60000);
      const actualEnd = new Date(new Date(shift.plannedEnd).getTime() + actualEndOffset * 60000);
      const breakMinutes = shift.breakMinutes + extraBreak;

      // Calculate worked time
      const workedMinutes = Math.floor((actualEnd.getTime() - actualStart.getTime()) / 60000) - breakMinutes;
      const workedHoursDecimal = workedMinutes / 60;

      // Calculate payments using the shift's hourly rate
      const employeePayment = workedHoursDecimal * shift.employeeHourlyRate;

      // Get client rate from contract
      const contract = contracts.find(c => c.id === shift.contractId);
      const clientRevenueGenerated = workedHoursDecimal * (contract?.clientHourlyRate || 0);

      // Calculate difference
      const differenceMinutes = workedMinutes - shift.plannedMinutes;

      // Create time entry with the hourly rate from the shift
      await prisma.timeEntry.create({
        data: {
          employeeId: shift.employeeId,
          contractId: shift.contractId,
          actualStart: getBerlinDate(actualStart),
          actualEnd: getBerlinDate(actualEnd),
          breakMinutes,
          workedMinutes,
          workedHoursDecimal,
          linkedShiftId: shift.id,
          plannedMinutes: shift.plannedMinutes,
          differenceMinutes,
          employeeHourlyRate: shift.employeeHourlyRate, // Store the rate used
          employeePayment,
          clientRevenueGenerated,
          status,
        },
      });

      // Update contract consumed hours
      await prisma.contract.update({
        where: { id: shift.contractId },
        data: {
          consumedHours: { increment: workedHoursDecimal },
        },
      });

      timeEntriesCreated++;
    }
  }

  console.log(`✅ Created ${timeEntriesCreated} time entries`);

  // Update contract remaining hours and status
  console.log('📊 Updating contract status...');
  for (const contract of contracts) {
    const updatedContract = await prisma.contract.findUnique({
      where: { id: contract.id },
    });

    if (updatedContract) {
      const remainingHours = updatedContract.totalContractedHours - updatedContract.consumedHours;
      let status = 'active';

      if (updatedContract.consumedHours > updatedContract.totalContractedHours) {
        status = 'over_consumed';
      } else if (updatedContract.consumedHours === updatedContract.totalContractedHours) {
        status = 'completed';
      }

      await prisma.contract.update({
        where: { id: contract.id },
        data: {
          remainingHours,
          status,
        },
      });
    }
  }

  // Create audit log entries
  console.log('📝 Creating audit log entries...');
  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: 'system_seed',
      entityType: 'System',
      entityId: null,
      oldValue: null,
      newValue: JSON.stringify({
        message: 'Database seeded with initial data',
        contracts: contracts.length,
        employees: employees.length,
        shifts: plannedShifts.length,
        timeEntries: timeEntriesCreated,
        hourlyRates: HOURLY_RATES,
      }),
    },
  });

  console.log('');
  console.log('🎉 Seed completed successfully!');
  console.log('');
  console.log('📋 Login Credentials:');
  console.log('   Admin: username=admin, password=admin123');
  console.log('   Employee: username=employee1-10, password=employee123');
  console.log('');
  console.log('💰 Hourly Rates per Shift Type:');
  console.log(`   Morning: €${HOURLY_RATES.morning}/hr`);
  console.log(`   Evening: €${HOURLY_RATES.evening}/hr`);
  console.log(`   Night: €${HOURLY_RATES.night}/hr`);
  console.log(`   Weekend: €${HOURLY_RATES.weekend}/hr`);
  console.log('');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
