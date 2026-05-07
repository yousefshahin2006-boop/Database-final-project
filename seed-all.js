require('dotenv').config();
const db = require('./db');

async function seedData() {
  try {
    await db.initPool();

    // Seed Airports
    const airports = [
      { AirportCode: 'JFK', city: 'New York', country: 'USA' },
      { AirportCode: 'LAX', city: 'Los Angeles', country: 'USA' },
      { AirportCode: 'LHR', city: 'London', country: 'UK' }
    ];

    for (const apt of airports) {
      try {
        await db.execute(
          `INSERT INTO airport (AirportCode, city, country) VALUES (:AirportCode, :city, :country)`,
          apt,
          { autoCommit: true }
        );
        console.log(`✓ Airport: ${apt.AirportCode}`);
      } catch (err) {
        if (err.errorNum === 1) {
          console.log(`⊘ Airport ${apt.AirportCode} already exists`);
        }
      }
    }

    // Seed Aircraft
    const aircraft = [
      { TailNumber: 'N123AA', Model: 'Boeing 777', Capacity: 350 },
      { TailNumber: 'N456BB', Model: 'Airbus A380', Capacity: 555 },
      { TailNumber: 'N789CC', Model: 'Boeing 737', Capacity: 189 }
    ];

    for (const plane of aircraft) {
      try {
        await db.execute(
          `INSERT INTO AIRCRAFT (TailNumber, Model, Capacity) VALUES (:TailNumber, :Model, :Capacity)`,
          plane,
          { autoCommit: true }
        );
        console.log(`✓ Aircraft: ${plane.TailNumber}`);
      } catch (err) {
        if (err.errorNum === 1) {
          console.log(`⊘ Aircraft ${plane.TailNumber} already exists`);
        }
      }
    }

    // Seed Passengers
    const passengers = [
      { passId: 1, passportNo: 'US123456', fname: 'Alice', lname: 'Brown', email: 'alice@example.com' },
      { passId: 2, passportNo: 'US234567', fname: 'Bob', lname: 'Green', email: 'bob@example.com' },
      { passId: 3, passportNo: 'UK345678', fname: 'Charlie', lname: 'White', email: 'charlie@example.com' }
    ];

    for (const pass of passengers) {
      try {
        await db.execute(
          `INSERT INTO passenger (passId, passportNo, fname, lname, email) VALUES (:passId, :passportNo, :fname, :lname, :email)`,
          pass,
          { autoCommit: true }
        );
        console.log(`✓ Passenger: ${pass.fname} ${pass.lname}`);
      } catch (err) {
        if (err.errorNum === 1) {
          console.log(`⊘ Passenger ${pass.passId} already exists`);
        }
      }
    }

    // Seed Gates
    const gates = [
      { airportCode: 'LAX', gateNum: 'A1', status: 'AVAILABLE', terminal: 'T1' },
      { airportCode: 'LAX', gateNum: 'A2', status: 'AVAILABLE', terminal: 'T1' },
      { airportCode: 'LHR', gateNum: 'B2', status: 'AVAILABLE', terminal: 'T2' },
      { airportCode: 'JFK', gateNum: 'C1', status: 'AVAILABLE', terminal: 'T3' }
    ];

    for (const gate of gates) {
      try {
        await db.execute(
          `INSERT INTO gate (airportCode, gateNum, status, terminal) VALUES (:airportCode, :gateNum, :status, :terminal)`,
          gate,
          { autoCommit: true }
        );
        console.log(`✓ Gate: ${gate.airportCode}-${gate.gateNum}`);
      } catch (err) {
        if (err.errorNum === 1) {
          console.log(`⊘ Gate ${gate.airportCode}-${gate.gateNum} already exists`);
        } else {
          console.error(`✗ Gate error:`, err.message);
        }
      }
    }

    // Seed Flights
    const flights = [
      { FlightNo: 'AA100', Departure: '2026-05-15 10:00', Arrival: '2026-05-15 13:00', TailNumber: 'N123AA', AirportCode: 'LAX', gateno: 'A1' },
      { FlightNo: 'BA200', Departure: '2026-05-16 14:00', Arrival: '2026-05-17 02:00', TailNumber: 'N456BB', AirportCode: 'LHR', gateno: 'B2' }
    ];

    for (const flight of flights) {
      try {
        await db.execute(
          `INSERT INTO FLIGHT (FlightNo, Departure, Arrival, TailNumber, AirportCode, gateno)
           VALUES (:FlightNo, TO_DATE(:Departure, 'YYYY-MM-DD HH24:MI'), TO_DATE(:Arrival, 'YYYY-MM-DD HH24:MI'), :TailNumber, :AirportCode, :gateno)`,
          flight,
          { autoCommit: true }
        );
        console.log(`✓ Flight: ${flight.FlightNo}`);
      } catch (err) {
        if (err.errorNum === 1) {
          console.log(`⊘ Flight ${flight.FlightNo} already exists`);
        } else {
          console.error(`✗ Flight error:`, err.message);
        }
      }
    }

    // Seed Reservations
    const reservations = [
      { ID: 1, bookingDate: '2026-05-10', seatNumber: '12A', passengerID: 1, FlightNo: 'AA100' },
      { ID: 2, bookingDate: '2026-05-10', seatNumber: '14B', passengerID: 2, FlightNo: 'AA100' },
      { ID: 3, bookingDate: '2026-05-11', seatNumber: '1A', passengerID: 3, FlightNo: 'BA200' }
    ];

    for (const res of reservations) {
      try {
        await db.execute(
          `INSERT INTO Reservations (ID, bookingDate, seatNumber, passengerID, FlightNo)
           VALUES (:ID, TO_DATE(:bookingDate, 'YYYY-MM-DD'), :seatNumber, :passengerID, :FlightNo)`,
          res,
          { autoCommit: true }
        );
        console.log(`✓ Reservation: ${res.ID}`);
      } catch (err) {
        if (err.errorNum === 1) {
          console.log(`⊘ Reservation ${res.ID} already exists`);
        } else {
          console.error(`✗ Reservation error:`, err.message);
        }
      }
    }

    console.log('\nSeed complete!');
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exit(1);
  } finally {
    await db.closePool();
  }
}

seedData();
