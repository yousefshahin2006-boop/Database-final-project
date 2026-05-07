require('dotenv').config();
const db = require('./db');

async function seedEmployees() {
  try {
    await db.initPool();

    const employees = [
      {
        EmpID: 1001,
        DOB: '1985-03-15',
        Name: 'John Smith',
        Salary: 75000,
        StartDate: '2018-06-01',
        supervisorId: null,
        bonus: 5000,
        supervDate: null
      },
      {
        EmpID: 1002,
        DOB: '1990-07-22',
        Name: 'Sarah Johnson',
        Salary: 65000,
        StartDate: '2019-09-15',
        supervisorId: 1001,
        bonus: 3500,
        supervDate: '2020-01-10'
      },
      {
        EmpID: 1003,
        DOB: '1988-11-30',
        Name: 'Michael Chen',
        Salary: 70000,
        StartDate: '2017-02-20',
        supervisorId: 1001,
        bonus: 4000,
        supervDate: '2019-05-15'
      },
      {
        EmpID: 1004,
        DOB: '1992-05-11',
        Name: 'Emily Rodriguez',
        Salary: 60000,
        StartDate: '2020-03-08',
        supervisorId: 1002,
        bonus: 2500,
        supervDate: '2021-07-01'
      },
      {
        EmpID: 1005,
        DOB: '1987-09-25',
        Name: 'David Williams',
        Salary: 72000,
        StartDate: '2018-11-12',
        supervisorId: 1001,
        bonus: 4500,
        supervDate: '2019-12-20'
      }
    ];

    for (const emp of employees) {
      try {
        await db.execute(
          `INSERT INTO Employee (EmpID, DOB, Name, Salary, StartDate, supervisorId, bonus, supervDate)
           VALUES (
            :EmpID,
            TO_DATE(:DOB, 'YYYY-MM-DD'),
            :Name,
            :Salary,
            TO_DATE(:StartDate, 'YYYY-MM-DD'),
            :supervisorId,
            :bonus,
            CASE WHEN :supervDate IS NULL THEN NULL ELSE TO_DATE(:supervDate, 'YYYY-MM-DD') END
           )`,
          emp,
          { autoCommit: true }
        );
        console.log(`✓ Inserted employee: ${emp.Name} (ID: ${emp.EmpID})`);
      } catch (err) {
        if (err.errorNum === 1) {
          console.log(`⊘ Employee ${emp.EmpID} already exists, skipping.`);
        } else {
          console.error(`✗ Failed to insert ${emp.Name}:`, err.message);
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

seedEmployees();
