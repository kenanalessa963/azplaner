import { NextRequest, NextResponse } from 'next/server';
import { authenticateUser, generateAuthTokens } from '@/lib/auth';
import { db } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { username, password } = body;

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username and password are required' },
        { status: 400 }
      );
    }

    const user = await authenticateUser(username, password);

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid credentials' },
        { status: 401 }
      );
    }

    const tokens = await generateAuthTokens(user.id, user.username, user.role);

    // Create audit log
    await db.auditLog.create({
      data: {
        userId: user.id,
        action: 'login',
        entityType: 'User',
        entityId: user.id,
        newValue: JSON.stringify({ username: user.username, loginTime: new Date().toISOString() }),
      },
    });

    return NextResponse.json({
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
      },
      ...tokens,
    });
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
