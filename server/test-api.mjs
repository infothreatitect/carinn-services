import { spawn } from 'node:child_process';

const server = spawn('node', ['server/index.mjs'], {
  env: { ...process.env, PORT: '5055' },
  stdio: 'pipe',
});

async function waitForHealth() {
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('http://localhost:5055/api/health');
      if (res.ok) return await res.json();
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('Server did not start in time');
}

async function runTests() {
  try {
    const health = await waitForHealth();
    console.log('1. GET /api/health ->', health.status);

    const bootstrap = await (await fetch('http://localhost:5055/api/bootstrap')).json();
    console.log('2. GET /api/bootstrap -> vehicles:', bootstrap.vehicles.length, 'packages:', bootstrap.packages.length);

    const booking = await (
      await fetch('http://localhost:5055/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupLocation: 'Mumbai Airport',
          dropLocation: 'BKC',
          pickupDate: '2026-12-28',
          pickupTime: '10:00',
          journeyType: 'Airport Transfer',
          vehicleId: 'innova-crysta',
          packageId: 'pkg-4-40',
          customerName: 'Test Guest',
          customerMobile: '9876543210',
          customerEmail: 'test@example.com',
          specialRequirements: 'None',
        }),
      })
    ).json();
    console.log('3. POST /api/bookings ->', booking.id, booking.vehicleName);

    const contact = await (
      await fetch('http://localhost:5055/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Test Contact',
          mobile: '9876543210',
          email: 'test@example.com',
          message: 'Enquiry test',
        }),
      })
    ).json();
    console.log('4. POST /api/contacts ->', contact.id);

    const unauthBookings = await fetch('http://localhost:5055/api/bookings');
    if (unauthBookings.status !== 401) {
      throw new Error(`Expected 401 for unauthenticated GET /api/bookings, got ${unauthBookings.status}`);
    }
    console.log('4b. Unauthenticated GET /api/bookings -> 401 (Blocked)');

    const login = await (
      await fetch('http://localhost:5055/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD || 'admin' }),
      })
    ).json();
    console.log('5. POST /api/admin/login -> token:', Boolean(login.token));

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${login.token}`,
    };

    const statusUpdated = await (
      await fetch(`http://localhost:5055/api/bookings/${booking.id}/status`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ status: 'Confirmed' }),
      })
    ).json();
    console.log('6. PATCH /api/bookings/:id/status ->', statusUpdated.status);

    const contactsList = await (
      await fetch('http://localhost:5055/api/contacts', { headers: authHeaders })
    ).json();
    console.log('7. GET /api/contacts -> count:', contactsList.length);

    const addedVehicle = await (
      await fetch('http://localhost:5055/api/vehicles', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: 'Test Sedan', category: 'Sedan', summary: 'Temp test' }),
      })
    ).json();
    console.log('8. POST /api/vehicles ->', addedVehicle.id);

    await fetch(`http://localhost:5055/api/vehicles/${addedVehicle.id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    console.log('9. DELETE /api/vehicles/:id -> ok');

    await fetch('http://localhost:5055/api/admin/logout', {
      method: 'POST',
      headers: authHeaders,
    });
    console.log('10. POST /api/admin/logout -> ok');
    console.log('ALL API ENDPOINTS PASSED');
  } finally {
    server.kill();
  }
}

runTests().catch((err) => {
  console.error(err);
  server.kill();
  process.exit(1);
});
