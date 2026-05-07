require('dotenv').config();
const db = require('./db');

async function createSchema() {
  try {
    await db.initPool();

    const tables = [
      // Main Employee Table
      `CREATE TABLE Employee (
        EmpID INT PRIMARY KEY,
        DOB DATE,
        Name VARCHAR2(100),
        Salary NUMBER(10, 2),
        StartDate DATE,
        supervisorId INT,
        bonus NUMBER(10, 2),
        supervDate DATE,
        CONSTRAINT fk_employee_supervisor FOREIGN KEY (supervisorId) REFERENCES Employee(EmpID)
      )`,

      // Employee Subtypes
      `CREATE TABLE Pilot (
        EmpID INT PRIMARY KEY,
        Certified_Aircrafts VARCHAR2(255),
        LicenseNum VARCHAR2(50),
        Rank VARCHAR2(50),
        CONSTRAINT fk_pilot_emp FOREIGN KEY (EmpID) REFERENCES Employee(EmpID)
      )`,

      `CREATE TABLE Security (
        EmpID INT PRIMARY KEY,
        Level VARCHAR2(50),
        Shift VARCHAR2(50),
        CONSTRAINT fk_security_emp FOREIGN KEY (EmpID) REFERENCES Employee(EmpID)
      )`,

      `CREATE TABLE Cabin_Crew (
        EmpID INT PRIMARY KEY,
        Role VARCHAR2(50),
        Language VARCHAR2(50),
        Training_Certificate VARCHAR2(100),
        CONSTRAINT fk_cabincrew_emp FOREIGN KEY (EmpID) REFERENCES Employee(EmpID)
      )`,

      // Employee Dependents
      `CREATE TABLE Dependents (
        EmpID INT,
        DepName VARCHAR2(100),
        Relationship VARCHAR2(50),
        PRIMARY KEY (EmpID, DepName),
        CONSTRAINT fk_dependents_emp FOREIGN KEY (EmpID) REFERENCES Employee(EmpID)
      )`,

      // Airport and Gates
      `CREATE TABLE airport (
        AirportCode VARCHAR2(10) PRIMARY KEY,
        city VARCHAR2(100),
        country VARCHAR2(100)
      )`,

      `CREATE TABLE gate (
        airportCode VARCHAR2(10),
        gateNum VARCHAR2(10),
        status VARCHAR2(20),
        terminal VARCHAR2(20),
        PRIMARY KEY (airportCode, gateNum),
        CONSTRAINT fk_gate_airport FOREIGN KEY (airportCode) REFERENCES airport(AirportCode)
      )`,

      // Manager
      `CREATE TABLE manager (
        EmpID INT PRIMARY KEY,
        officeNo VARCHAR2(20),
        airportCode VARCHAR2(10),
        CONSTRAINT fk_manager_emp FOREIGN KEY (EmpID) REFERENCES Employee(EmpID),
        CONSTRAINT fk_manager_airport FOREIGN KEY (airportCode) REFERENCES airport(AirportCode)
      )`,

      // Flight Operations
      `CREATE TABLE AIRCRAFT (
        TailNumber VARCHAR2(20) PRIMARY KEY,
        Model VARCHAR2(50),
        Capacity INT
      )`,

      `CREATE TABLE FLIGHT (
        FlightNo VARCHAR2(20) PRIMARY KEY,
        Departure DATE,
        Arrival DATE,
        TailNumber VARCHAR2(20),
        AirportCode VARCHAR2(10),
        gateno VARCHAR2(10),
        CONSTRAINT fk_flight_aircraft FOREIGN KEY (TailNumber) REFERENCES AIRCRAFT(TailNumber),
        CONSTRAINT fk_flight_gate FOREIGN KEY (AirportCode, gateno) REFERENCES gate(airportCode, gateNum)
      )`,

      // Crew Assignments
      `CREATE TABLE F_Has_P (
        FlightNo VARCHAR2(20),
        empId INT,
        PRIMARY KEY (FlightNo, empId),
        CONSTRAINT fk_fhasp_flight FOREIGN KEY (FlightNo) REFERENCES FLIGHT(FlightNo),
        CONSTRAINT fk_fhasp_pilot FOREIGN KEY (empId) REFERENCES Pilot(EmpID)
      )`,

      `CREATE TABLE F_Has_CC (
        FlightNo VARCHAR2(20),
        empId INT,
        PRIMARY KEY (FlightNo, empId),
        CONSTRAINT fk_fhascc_flight FOREIGN KEY (FlightNo) REFERENCES FLIGHT(FlightNo),
        CONSTRAINT fk_fhascc_cc FOREIGN KEY (empId) REFERENCES Cabin_Crew(EmpID)
      )`,

      // Passengers
      `CREATE TABLE passenger (
        passId INT PRIMARY KEY,
        passportNo VARCHAR2(50),
        fname VARCHAR2(50),
        lname VARCHAR2(50),
        email VARCHAR2(100)
      )`,

      `CREATE TABLE phone_pass (
        passId INT,
        phoneNum VARCHAR2(20),
        PRIMARY KEY (passId, phoneNum),
        CONSTRAINT fk_phone_pass FOREIGN KEY (passId) REFERENCES passenger(passId)
      )`,

      // Passenger Subtypes
      `CREATE TABLE ADULT_passenger (
        passId INT PRIMARY KEY,
        CreditCardOnFile VARCHAR2(50),
        CONSTRAINT fk_adult_pass FOREIGN KEY (passId) REFERENCES passenger(passId)
      )`,

      `CREATE TABLE MINOR_passenger (
        passId INT PRIMARY KEY,
        guardianContactNo VARCHAR2(20),
        GuardianPhone VARCHAR2(20),
        requiresEscort CHAR(1),
        CONSTRAINT fk_minor_pass FOREIGN KEY (passId) REFERENCES passenger(passId)
      )`,

      // Reservations
      `CREATE TABLE Reservations (
        ID INT PRIMARY KEY,
        bookingDate DATE,
        seatNumber VARCHAR2(10),
        passengerID INT,
        FlightNo VARCHAR2(20),
        CONSTRAINT fk_res_pass FOREIGN KEY (passengerID) REFERENCES passenger(passId),
        CONSTRAINT fk_res_flight FOREIGN KEY (FlightNo) REFERENCES FLIGHT(FlightNo)
      )`,

      `CREATE TABLE Boarding_pass (
        ID INT PRIMARY KEY,
        Reservation_ID INT,
        Gate_number VARCHAR2(10),
        Check_in_time TIMESTAMP,
        CONSTRAINT fk_bp_res FOREIGN KEY (Reservation_ID) REFERENCES Reservations(ID)
      )`
    ];

    for (const sql of tables) {
      try {
        await db.execute(sql, {}, { autoCommit: true });
        const tableName = sql.match(/CREATE TABLE (\w+)/i)[1];
        console.log(`✓ Created table: ${tableName}`);
      } catch (err) {
        if (err.errorNum === 955) {
          const tableName = sql.match(/CREATE TABLE (\w+)/i)[1];
          console.log(`⊘ Table ${tableName} already exists`);
        } else {
          console.error(`✗ Error:`, err.message);
        }
      }
    }

    console.log('\nSchema initialization complete!');
  } catch (err) {
    console.error('Schema creation failed:', err.message);
    process.exit(1);
  } finally {
    await db.closePool();
  }
}

createSchema();
