import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser, isAdmin } from '@/lib/auth';
import { db } from '@/lib/db';

// GET /api/reports - Generate and export reports
export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    const user = await getAuthUser(authHeader);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!isAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const reportType = searchParams.get('type') || 'payroll';
    const format = searchParams.get('format') || 'json';
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    const dateFilter: Record<string, Date> = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = new Date(endDate);

    // Fetch data based on report type
    let reportData: unknown;

    if (reportType === 'payroll') {
      const whereClause = startDate || endDate ? { actualStart: dateFilter } : {};

      const employeePayrolls = await db.timeEntry.groupBy({
        by: ['employeeId'],
        _sum: {
          workedHoursDecimal: true,
          employeePayment: true,
        },
        _count: true,
        where: whereClause,
      });

      const employees = await db.user.findMany({
        where: {
          id: { in: employeePayrolls.map(e => e.employeeId) },
        },
        select: { id: true, fullName: true, username: true },
      });

      const employeeMap = new Map(employees.map(e => [e.id, e]));
      reportData = employeePayrolls.map(p => ({
        employee: employeeMap.get(p.employeeId),
        totalHours: p._sum.workedHoursDecimal || 0,
        totalPayment: p._sum.employeePayment || 0,
        entryCount: p._count,
      }));
    } else if (reportType === 'contracts') {
      const whereClause = startDate || endDate ? { actualStart: dateFilter } : {};

      const contractProfits = await db.timeEntry.groupBy({
        by: ['contractId'],
        _sum: {
          workedHoursDecimal: true,
          clientRevenueGenerated: true,
          employeePayment: true,
        },
        _count: true,
        where: whereClause,
      });

      const contracts = await db.contract.findMany({
        where: {
          id: { in: contractProfits.map(c => c.contractId) },
        },
        select: {
          id: true,
          companyName: true,
          clientHourlyRate: true,
          totalContractedHours: true,
          consumedHours: true,
          status: true,
        },
      });

      const contractMap = new Map(contracts.map(c => [c.id, c]));
      reportData = contractProfits.map(p => {
        const contract = contractMap.get(p.contractId);
        const revenue = p._sum.clientRevenueGenerated || 0;
        const payroll = p._sum.employeePayment || 0;
        return {
          companyName: contract?.companyName || 'Unknown',
          totalHours: p._sum.workedHoursDecimal || 0,
          totalRevenue: revenue,
          totalPayroll: payroll,
          netProfit: revenue - payroll,
          profitMargin: revenue > 0 ? ((revenue - payroll) / revenue) * 100 : 0,
        };
      });
    } else if (reportType === 'profit') {
      const whereClause = startDate || endDate ? { actualStart: dateFilter } : {};

      const entries = await db.timeEntry.findMany({
        where: whereClause,
        select: {
          actualStart: true,
          clientRevenueGenerated: true,
          employeePayment: true,
          workedHoursDecimal: true,
          employee: { select: { fullName: true } },
          contract: { select: { companyName: true } },
        },
        orderBy: { actualStart: 'desc' },
      });

      reportData = entries.map(e => ({
        date: e.actualStart.toISOString().split('T')[0],
        employee: e.employee.fullName,
        contract: e.contract.companyName,
        hours: e.workedHoursDecimal,
        revenue: e.clientRevenueGenerated,
        payroll: e.employeePayment,
        profit: e.clientRevenueGenerated - e.employeePayment,
      }));
    }

    if (format === 'json') {
      return NextResponse.json({
        type: reportType,
        data: reportData,
        generatedAt: new Date().toISOString(),
      });
    }

    // For CSV/Excel format
    if (format === 'csv' || format === 'excel') {
      // Convert data to CSV
      let csv = '';
      const dataArray = reportData as Record<string, unknown>[];

      if (dataArray.length > 0) {
        const headers = Object.keys(dataArray[0]);
        csv = headers.join(',') + '\n';
        csv += dataArray.map(row =>
          headers.map(h => {
            const val = row[h];
            if (typeof val === 'object' && val !== null) {
              return `"${(val as Record<string, unknown>).fullName || (val as Record<string, unknown>).companyName || JSON.stringify(val)}"`;
            }
            return typeof val === 'string' ? `"${val}"` : val;
          }).join(',')
        ).join('\n');
      }

      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="${reportType}_report_${new Date().toISOString().split('T')[0]}.csv"`,
        },
      });
    }

    return NextResponse.json({ error: 'Invalid format' }, { status: 400 });
  } catch (error) {
    console.error('Generate report error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
