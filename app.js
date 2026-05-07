const path = require('path');
const express = require('express');
require('dotenv').config();

const db = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function toNullableNumber(value) {
  if (value === '' || value === undefined || value === null) {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function mapDbError(err) {
  if (!err || !err.errorNum) {
    return 'Unexpected database error.';
  }

  if (err.errorNum === 1) {
    return 'Duplicate primary key or unique value. Please use a different ID/value.';
  }

  if (err.errorNum === 2291) {
    return 'Referenced record does not exist (foreign key constraint).';
  }

  if (err.errorNum === 2292) {
    return 'Cannot delete this employee because related records exist.';
  }

  return 'Database operation failed.';
}

async function countEmployeeReferences(empId) {
  const sql = `
    SELECT source, ref_count
    FROM (
      SELECT 'Pilot' source, COUNT(*) ref_count FROM Pilot WHERE EmpID = :empId
      UNION ALL
      SELECT 'Security' source, COUNT(*) ref_count FROM Security WHERE EmpID = :empId
      UNION ALL
      SELECT 'Cabin_Crew' source, COUNT(*) ref_count FROM Cabin_Crew WHERE EmpID = :empId
      UNION ALL
      SELECT 'Dependents' source, COUNT(*) ref_count FROM Dependents WHERE EmpID = :empId
      UNION ALL
      SELECT 'manager' source, COUNT(*) ref_count FROM manager WHERE EmpID = :empId
      UNION ALL
      SELECT 'Employee (supervised staff)' source, COUNT(*) ref_count FROM Employee WHERE supervisorId = :empId
    )
    WHERE ref_count > 0
  `;

  const result = await db.execute(sql, { empId });
  return result.rows;
}

app.get('/health', async (req, res) => {
  try {
    await db.execute('SELECT 1 AS ok FROM dual');
    res.json({ success: true, data: { status: 'OK' } });
  } catch (err) {
    res.status(503).json({ success: false, error: 'Database unavailable' });
  }
});

app.get('/', (req, res) => {
  res.redirect('/employees');
});

app.get('/employees', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const sql = `
      SELECT EmpID, Name, DOB, Salary, StartDate, supervisorId, bonus, supervDate
      FROM Employee
      WHERE (:search IS NULL OR UPPER(Name) LIKE UPPER(:searchLike) OR TO_CHAR(EmpID) = :searchExact)
      ORDER BY EmpID
    `;

    const binds = {
      search: search || null,
      searchLike: `%${search}%`,
      searchExact: search
    };

    const result = await db.execute(sql, binds);
    res.render('employees/index', {
      title: 'Employees',
      employees: result.rows,
      search,
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    next(err);
  }
});

app.get('/employees/new', (req, res) => {
  res.render('employees/new', {
    title: 'Add Employee',
    formData: {},
    error: null
  });
});

app.post('/employees', async (req, res) => {
  const formData = req.body;
  const empId = toNullableNumber(formData.EmpID);
  const salary = toNullableNumber(formData.Salary);
  const supervisorId = toNullableNumber(formData.supervisorId);
  const bonus = toNullableNumber(formData.bonus);

  if (!Number.isInteger(empId)) {
    return res.status(400).render('employees/new', {
      title: 'Add Employee',
      formData,
      error: 'EmpID must be an integer.'
    });
  }

  if ((salary !== null && Number.isNaN(salary)) || (bonus !== null && Number.isNaN(bonus))) {
    return res.status(400).render('employees/new', {
      title: 'Add Employee',
      formData,
      error: 'Salary and bonus must be valid numbers.'
    });
  }

  try {
    await db.execute(
      `INSERT INTO Employee (EmpID, DOB, Name, Salary, StartDate, supervisorId, bonus, supervDate)
       VALUES (
        :EmpID,
        CASE WHEN :DOB IS NULL OR :DOB = '' THEN NULL ELSE TO_DATE(:DOB, 'YYYY-MM-DD') END,
        :Name,
        :Salary,
        CASE WHEN :StartDate IS NULL OR :StartDate = '' THEN NULL ELSE TO_DATE(:StartDate, 'YYYY-MM-DD') END,
        :supervisorId,
        :bonus,
        CASE WHEN :supervDate IS NULL OR :supervDate = '' THEN NULL ELSE TO_DATE(:supervDate, 'YYYY-MM-DD') END
       )`,
      {
        EmpID: empId,
        DOB: formData.DOB || null,
        Name: (formData.Name || '').trim(),
        Salary: salary,
        StartDate: formData.StartDate || null,
        supervisorId,
        bonus,
        supervDate: formData.supervDate || null
      },
      { autoCommit: true }
    );

    return res.redirect('/employees?message=Employee%20created%20successfully');
  } catch (err) {
    return res.status(400).render('employees/new', {
      title: 'Add Employee',
      formData,
      error: mapDbError(err)
    });
  }
});

app.get('/employees/:id', async (req, res, next) => {
  try {
    const empId = Number(req.params.id);
    const result = await db.execute(
      `SELECT e.EmpID, e.DOB, e.Name, e.Salary, e.StartDate, e.supervisorId, e.bonus, e.supervDate,
              s.Name AS SupervisorName
       FROM Employee e
       LEFT JOIN Employee s ON s.EmpID = e.supervisorId
       WHERE e.EmpID = :empId`,
      { empId }
    );

    if (!result.rows.length) {
      return res.redirect('/employees?error=Employee%20not%20found');
    }

    return res.render('employees/show', {
      title: 'Employee Details',
      employee: result.rows[0],
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/employees/:id/edit', async (req, res, next) => {
  try {
    const empId = Number(req.params.id);
    const result = await db.execute('SELECT * FROM Employee WHERE EmpID = :empId', { empId });

    if (!result.rows.length) {
      return res.redirect('/employees?error=Employee%20not%20found');
    }

    return res.render('employees/edit', {
      title: 'Edit Employee',
      formData: result.rows[0],
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/employees/:id/edit', async (req, res) => {
  const empId = Number(req.params.id);
  const formData = req.body;
  const salary = toNullableNumber(formData.Salary);
  const supervisorId = toNullableNumber(formData.supervisorId);
  const bonus = toNullableNumber(formData.bonus);

  if ((salary !== null && Number.isNaN(salary)) || (bonus !== null && Number.isNaN(bonus))) {
    return res.status(400).render('employees/edit', {
      title: 'Edit Employee',
      formData: { ...formData, EmpID: empId },
      error: 'Salary and bonus must be valid numbers.'
    });
  }

  try {
    const result = await db.execute(
      `UPDATE Employee
       SET DOB = CASE WHEN :DOB IS NULL OR :DOB = '' THEN NULL ELSE TO_DATE(:DOB, 'YYYY-MM-DD') END,
           Name = :Name,
           Salary = :Salary,
           StartDate = CASE WHEN :StartDate IS NULL OR :StartDate = '' THEN NULL ELSE TO_DATE(:StartDate, 'YYYY-MM-DD') END,
           supervisorId = :supervisorId,
           bonus = :bonus,
           supervDate = CASE WHEN :supervDate IS NULL OR :supervDate = '' THEN NULL ELSE TO_DATE(:supervDate, 'YYYY-MM-DD') END
       WHERE EmpID = :EmpID`,
      {
        EmpID: empId,
        DOB: formData.DOB || null,
        Name: (formData.Name || '').trim(),
        Salary: salary,
        StartDate: formData.StartDate || null,
        supervisorId,
        bonus,
        supervDate: formData.supervDate || null
      },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/employees?error=Employee%20not%20found');
    }

    return res.redirect(`/employees/${empId}?message=Employee%20updated%20successfully`);
  } catch (err) {
    return res.status(400).render('employees/edit', {
      title: 'Edit Employee',
      formData: { ...formData, EmpID: empId },
      error: mapDbError(err)
    });
  }
});

app.post('/employees/:id/delete', async (req, res) => {
  const empId = Number(req.params.id);

  try {
    const refs = await countEmployeeReferences(empId);
    if (refs.length > 0) {
      const summary = refs.map((r) => `${r.SOURCE}: ${r.REF_COUNT}`).join(', ');
      return res.redirect(`/employees/${empId}?error=${encodeURIComponent(`Cannot delete. Related records found (${summary}).`)}`);
    }

    const result = await db.execute('DELETE FROM Employee WHERE EmpID = :empId', { empId }, { autoCommit: true });

    if (!result.rowsAffected) {
      return res.redirect('/employees?error=Employee%20not%20found');
    }

    return res.redirect('/employees?message=Employee%20deleted%20successfully');
  } catch (err) {
    return res.redirect(`/employees/${empId}?error=${encodeURIComponent(mapDbError(err))}`);
  }
});

// ======== AIRPORT ROUTES ========
app.get('/airports', async (req, res, next) => {
  try {
    const result = await db.execute('SELECT * FROM airport ORDER BY AirportCode');
    res.render('airports/index', {
      title: 'Airports',
      airports: result.rows,
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/airports/new', (req, res) => {
  res.render('airports/new', {
    title: 'Add Airport',
    formData: {},
    error: null
  });
});

app.post('/airports', async (req, res) => {
  const formData = req.body;

  if (!formData.AirportCode || !formData.city || !formData.country) {
    return res.status(400).render('airports/new', {
      title: 'Add Airport',
      formData,
      error: 'Airport Code, City, and Country are required.'
    });
  }

  try {
    await db.execute(
      `INSERT INTO airport (AirportCode, city, country) VALUES (:AirportCode, :city, :country)`,
      formData,
      { autoCommit: true }
    );
    return res.redirect('/airports?message=Airport%20created%20successfully');
  } catch (err) {
    return res.status(400).render('airports/new', {
      title: 'Add Airport',
      formData,
      error: mapDbError(err)
    });
  }
});

app.get('/airports/:code', async (req, res, next) => {
  try {
    const result = await db.execute(
      'SELECT * FROM airport WHERE AirportCode = :code',
      { code: req.params.code }
    );

    if (!result.rows.length) {
      return res.redirect('/airports?error=Airport%20not%20found');
    }

    return res.render('airports/show', {
      title: 'Airport Details',
      airport: result.rows[0],
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/airports/:code/edit', async (req, res, next) => {
  try {
    const result = await db.execute(
      'SELECT * FROM airport WHERE AirportCode = :code',
      { code: req.params.code }
    );

    if (!result.rows.length) {
      return res.redirect('/airports?error=Airport%20not%20found');
    }

    return res.render('airports/edit', {
      title: 'Edit Airport',
      formData: result.rows[0],
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/airports/:code/edit', async (req, res) => {
  const code = req.params.code;
  const formData = req.body;

  try {
    const result = await db.execute(
      `UPDATE airport SET city = :city, country = :country WHERE AirportCode = :code`,
      { city: formData.city, country: formData.country, code },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/airports?error=Airport%20not%20found');
    }

    return res.redirect(`/airports/${code}?message=Airport%20updated%20successfully`);
  } catch (err) {
    return res.status(400).render('airports/edit', {
      title: 'Edit Airport',
      formData: { ...formData, AirportCode: code },
      error: mapDbError(err)
    });
  }
});

app.post('/airports/:code/delete', async (req, res) => {
  const code = req.params.code;

  try {
    const result = await db.execute(
      'DELETE FROM airport WHERE AirportCode = :code',
      { code },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/airports?error=Airport%20not%20found');
    }

    return res.redirect('/airports?message=Airport%20deleted%20successfully');
  } catch (err) {
    return res.redirect(`/airports/${code}?error=${encodeURIComponent(mapDbError(err))}`);
  }
});

// ======== PASSENGER ROUTES ========
app.get('/passengers', async (req, res, next) => {
  try {
    const search = (req.query.search || '').trim();
    const sql = `
      SELECT passId, passportNo, fname, lname, email
      FROM passenger
      WHERE (:search IS NULL OR UPPER(fname) LIKE UPPER(:searchLike) OR UPPER(lname) LIKE UPPER(:searchLike) OR TO_CHAR(passId) = :searchExact)
      ORDER BY passId
    `;

    const binds = {
      search: search || null,
      searchLike: `%${search}%`,
      searchExact: search
    };

    const result = await db.execute(sql, binds);
    res.render('passengers/index', {
      title: 'Passengers',
      passengers: result.rows,
      search,
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/passengers/new', (req, res) => {
  res.render('passengers/new', {
    title: 'Add Passenger',
    formData: {},
    error: null
  });
});

app.post('/passengers', async (req, res) => {
  const formData = req.body;
  const passId = toNullableNumber(formData.passId);

  if (!Number.isInteger(passId) || passId <= 0) {
    return res.status(400).render('passengers/new', {
      title: 'Add Passenger',
      formData,
      error: 'Passenger ID must be a positive integer.'
    });
  }

  if (!formData.fname || !formData.lname) {
    return res.status(400).render('passengers/new', {
      title: 'Add Passenger',
      formData,
      error: 'First Name and Last Name are required.'
    });
  }

  try {
    await db.execute(
      `INSERT INTO passenger (passId, passportNo, fname, lname, email)
       VALUES (:passId, :passportNo, :fname, :lname, :email)`,
      {
        passId,
        passportNo: formData.passportNo || null,
        fname: formData.fname.trim(),
        lname: formData.lname.trim(),
        email: formData.email || null
      },
      { autoCommit: true }
    );

    return res.redirect('/passengers?message=Passenger%20created%20successfully');
  } catch (err) {
    return res.status(400).render('passengers/new', {
      title: 'Add Passenger',
      formData,
      error: mapDbError(err)
    });
  }
});

app.get('/passengers/:id', async (req, res, next) => {
  try {
    const passId = Number(req.params.id);
    const result = await db.execute(
      'SELECT * FROM passenger WHERE passId = :passId',
      { passId }
    );

    if (!result.rows.length) {
      return res.redirect('/passengers?error=Passenger%20not%20found');
    }

    return res.render('passengers/show', {
      title: 'Passenger Details',
      passenger: result.rows[0],
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/passengers/:id/edit', async (req, res, next) => {
  try {
    const passId = Number(req.params.id);
    const result = await db.execute(
      'SELECT * FROM passenger WHERE passId = :passId',
      { passId }
    );

    if (!result.rows.length) {
      return res.redirect('/passengers?error=Passenger%20not%20found');
    }

    return res.render('passengers/edit', {
      title: 'Edit Passenger',
      formData: result.rows[0],
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/passengers/:id/edit', async (req, res) => {
  const passId = Number(req.params.id);
  const formData = req.body;

  if (!formData.fname || !formData.lname) {
    return res.status(400).render('passengers/edit', {
      title: 'Edit Passenger',
      formData: { ...formData, passId },
      error: 'First Name and Last Name are required.'
    });
  }

  try {
    const result = await db.execute(
      `UPDATE passenger
       SET passportNo = :passportNo, fname = :fname, lname = :lname, email = :email
       WHERE passId = :passId`,
      {
        passportNo: formData.passportNo || null,
        fname: formData.fname.trim(),
        lname: formData.lname.trim(),
        email: formData.email || null,
        passId
      },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/passengers?error=Passenger%20not%20found');
    }

    return res.redirect(`/passengers/${passId}?message=Passenger%20updated%20successfully`);
  } catch (err) {
    return res.status(400).render('passengers/edit', {
      title: 'Edit Passenger',
      formData: { ...formData, passId },
      error: mapDbError(err)
    });
  }
});

app.post('/passengers/:id/delete', async (req, res) => {
  const passId = Number(req.params.id);

  try {
    const result = await db.execute(
      'DELETE FROM passenger WHERE passId = :passId',
      { passId },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/passengers?error=Passenger%20not%20found');
    }

    return res.redirect('/passengers?message=Passenger%20deleted%20successfully');
  } catch (err) {
    return res.redirect(`/passengers/${passId}?error=${encodeURIComponent(mapDbError(err))}`);
  }
});

// ======== AIRCRAFT ROUTES ========
app.get('/aircraft', async (req, res, next) => {
  try {
    const result = await db.execute('SELECT * FROM AIRCRAFT ORDER BY TailNumber');
    res.render('aircraft/index', {
      title: 'Aircraft',
      aircraft: result.rows,
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/aircraft/new', (req, res) => {
  res.render('aircraft/new', {
    title: 'Add Aircraft',
    formData: {},
    error: null
  });
});

app.post('/aircraft', async (req, res) => {
  const formData = req.body;
  const capacity = toNullableNumber(formData.Capacity);

  if (!formData.TailNumber || !formData.Model) {
    return res.status(400).render('aircraft/new', {
      title: 'Add Aircraft',
      formData,
      error: 'Tail Number and Model are required.'
    });
  }

  if (capacity !== null && Number.isNaN(capacity)) {
    return res.status(400).render('aircraft/new', {
      title: 'Add Aircraft',
      formData,
      error: 'Capacity must be a valid number.'
    });
  }

  try {
    await db.execute(
      `INSERT INTO AIRCRAFT (TailNumber, Model, Capacity) VALUES (:TailNumber, :Model, :Capacity)`,
      {
        TailNumber: formData.TailNumber.trim().toUpperCase(),
        Model: formData.Model.trim(),
        Capacity: capacity
      },
      { autoCommit: true }
    );

    return res.redirect('/aircraft?message=Aircraft%20created%20successfully');
  } catch (err) {
    return res.status(400).render('aircraft/new', {
      title: 'Add Aircraft',
      formData,
      error: mapDbError(err)
    });
  }
});

app.get('/aircraft/:tailNumber', async (req, res, next) => {
  try {
    const result = await db.execute(
      'SELECT * FROM AIRCRAFT WHERE TailNumber = :tailNumber',
      { tailNumber: req.params.tailNumber }
    );

    if (!result.rows.length) {
      return res.redirect('/aircraft?error=Aircraft%20not%20found');
    }

    return res.render('aircraft/show', {
      title: 'Aircraft Details',
      plane: result.rows[0],
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/aircraft/:tailNumber/edit', async (req, res, next) => {
  try {
    const result = await db.execute(
      'SELECT * FROM AIRCRAFT WHERE TailNumber = :tailNumber',
      { tailNumber: req.params.tailNumber }
    );

    if (!result.rows.length) {
      return res.redirect('/aircraft?error=Aircraft%20not%20found');
    }

    return res.render('aircraft/edit', {
      title: 'Edit Aircraft',
      formData: result.rows[0],
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/aircraft/:tailNumber/edit', async (req, res) => {
  const tailNumber = req.params.tailNumber;
  const formData = req.body;
  const capacity = toNullableNumber(formData.Capacity);

  if (!formData.Model) {
    return res.status(400).render('aircraft/edit', {
      title: 'Edit Aircraft',
      formData: { ...formData, TailNumber: tailNumber },
      error: 'Model is required.'
    });
  }

  if (capacity !== null && Number.isNaN(capacity)) {
    return res.status(400).render('aircraft/edit', {
      title: 'Edit Aircraft',
      formData: { ...formData, TailNumber: tailNumber },
      error: 'Capacity must be a valid number.'
    });
  }

  try {
    const result = await db.execute(
      `UPDATE AIRCRAFT SET Model = :Model, Capacity = :Capacity WHERE TailNumber = :TailNumber`,
      { Model: formData.Model.trim(), Capacity: capacity, TailNumber: tailNumber },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/aircraft?error=Aircraft%20not%20found');
    }

    return res.redirect(`/aircraft/${tailNumber}?message=Aircraft%20updated%20successfully`);
  } catch (err) {
    return res.status(400).render('aircraft/edit', {
      title: 'Edit Aircraft',
      formData: { ...formData, TailNumber: tailNumber },
      error: mapDbError(err)
    });
  }
});

app.post('/aircraft/:tailNumber/delete', async (req, res) => {
  const tailNumber = req.params.tailNumber;

  try {
    const result = await db.execute(
      'DELETE FROM AIRCRAFT WHERE TailNumber = :TailNumber',
      { TailNumber: tailNumber },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/aircraft?error=Aircraft%20not%20found');
    }

    return res.redirect('/aircraft?message=Aircraft%20deleted%20successfully');
  } catch (err) {
    return res.redirect(`/aircraft/${tailNumber}?error=${encodeURIComponent(mapDbError(err))}`);
  }
});

// ======== FLIGHT ROUTES ========
app.get('/flights', async (req, res, next) => {
  try {
    const result = await db.execute(
      `SELECT f.FlightNo, f.Departure, f.Arrival, f.TailNumber, f.AirportCode, f.gateno, a.Model
       FROM FLIGHT f
       LEFT JOIN AIRCRAFT a ON a.TailNumber = f.TailNumber
       ORDER BY f.FlightNo`
    );
    res.render('flights/index', {
      title: 'Flights',
      flights: result.rows,
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/flights/new', async (req, res, next) => {
  try {
    const aircraftResult = await db.execute('SELECT TailNumber, Model FROM AIRCRAFT ORDER BY TailNumber');
    const airportResult = await db.execute('SELECT AirportCode, city FROM airport ORDER BY AirportCode');

    res.render('flights/new', {
      title: 'Add Flight',
      formData: {},
      aircraft: aircraftResult.rows,
      airports: airportResult.rows,
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/flights', async (req, res, next) => {
  try {
    const formData = req.body;

    if (!formData.FlightNo || !formData.TailNumber) {
      const aircraftResult = await db.execute('SELECT TailNumber, Model FROM AIRCRAFT ORDER BY TailNumber');
      const airportResult = await db.execute('SELECT AirportCode, city FROM airport ORDER BY AirportCode');

      return res.status(400).render('flights/new', {
        title: 'Add Flight',
        formData,
        aircraft: aircraftResult.rows,
        airports: airportResult.rows,
        error: 'Flight Number and Aircraft are required.'
      });
    }

    await db.execute(
      `INSERT INTO FLIGHT (FlightNo, Departure, Arrival, TailNumber, AirportCode, gateno)
       VALUES (
        :FlightNo,
        CASE WHEN :Departure IS NULL OR :Departure = '' THEN NULL ELSE TO_DATE(:Departure, 'YYYY-MM-DD HH24:MI') END,
        CASE WHEN :Arrival IS NULL OR :Arrival = '' THEN NULL ELSE TO_DATE(:Arrival, 'YYYY-MM-DD HH24:MI') END,
        :TailNumber,
        :AirportCode,
        :gateno
       )`,
      formData,
      { autoCommit: true }
    );

    return res.redirect('/flights?message=Flight%20created%20successfully');
  } catch (err) {
    const aircraftResult = await db.execute('SELECT TailNumber, Model FROM AIRCRAFT ORDER BY TailNumber');
    const airportResult = await db.execute('SELECT AirportCode, city FROM airport ORDER BY AirportCode');

    return res.status(400).render('flights/new', {
      title: 'Add Flight',
      formData: req.body,
      aircraft: aircraftResult.rows,
      airports: airportResult.rows,
      error: mapDbError(err)
    });
  }
});

app.get('/flights/:flightNo', async (req, res, next) => {
  try {
    const result = await db.execute(
      `SELECT f.*, a.Model, a.Capacity
       FROM FLIGHT f
       LEFT JOIN AIRCRAFT a ON a.TailNumber = f.TailNumber
       WHERE f.FlightNo = :flightNo`,
      { flightNo: req.params.flightNo }
    );

    if (!result.rows.length) {
      return res.redirect('/flights?error=Flight%20not%20found');
    }

    return res.render('flights/show', {
      title: 'Flight Details',
      flight: result.rows[0],
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/flights/:flightNo/edit', async (req, res, next) => {
  try {
    const flightResult = await db.execute(
      'SELECT * FROM FLIGHT WHERE FlightNo = :flightNo',
      { flightNo: req.params.flightNo }
    );

    if (!flightResult.rows.length) {
      return res.redirect('/flights?error=Flight%20not%20found');
    }

    const aircraftResult = await db.execute('SELECT TailNumber, Model FROM AIRCRAFT ORDER BY TailNumber');
    const airportResult = await db.execute('SELECT AirportCode, city FROM airport ORDER BY AirportCode');

    return res.render('flights/edit', {
      title: 'Edit Flight',
      formData: flightResult.rows[0],
      aircraft: aircraftResult.rows,
      airports: airportResult.rows,
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/flights/:flightNo/edit', async (req, res, next) => {
  const flightNo = req.params.flightNo;
  const formData = req.body;

  try {
    const result = await db.execute(
      `UPDATE FLIGHT
       SET Departure = CASE WHEN :Departure IS NULL OR :Departure = '' THEN NULL ELSE TO_DATE(:Departure, 'YYYY-MM-DD HH24:MI') END,
           Arrival = CASE WHEN :Arrival IS NULL OR :Arrival = '' THEN NULL ELSE TO_DATE(:Arrival, 'YYYY-MM-DD HH24:MI') END,
           TailNumber = :TailNumber,
           AirportCode = :AirportCode,
           gateno = :gateno
       WHERE FlightNo = :FlightNo`,
      { ...formData, FlightNo: flightNo },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/flights?error=Flight%20not%20found');
    }

    return res.redirect(`/flights/${flightNo}?message=Flight%20updated%20successfully`);
  } catch (err) {
    const aircraftResult = await db.execute('SELECT TailNumber, Model FROM AIRCRAFT ORDER BY TailNumber');
    const airportResult = await db.execute('SELECT AirportCode, city FROM airport ORDER BY AirportCode');

    return res.status(400).render('flights/edit', {
      title: 'Edit Flight',
      formData: { ...formData, FlightNo: flightNo },
      aircraft: aircraftResult.rows,
      airports: airportResult.rows,
      error: mapDbError(err)
    });
  }
});

app.post('/flights/:flightNo/delete', async (req, res) => {
  const flightNo = req.params.flightNo;

  try {
    const result = await db.execute(
      'DELETE FROM FLIGHT WHERE FlightNo = :flightNo',
      { flightNo },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/flights?error=Flight%20not%20found');
    }

    return res.redirect('/flights?message=Flight%20deleted%20successfully');
  } catch (err) {
    return res.redirect(`/flights/${flightNo}?error=${encodeURIComponent(mapDbError(err))}`);
  }
});

// ======== RESERVATIONS ROUTES ========
app.get('/reservations', async (req, res, next) => {
  try {
    const result = await db.execute(
      `SELECT r.ID, r.bookingDate, r.seatNumber, r.passengerID, r.FlightNo, p.fname, p.lname
       FROM Reservations r
       LEFT JOIN passenger p ON p.passId = r.passengerID
       ORDER BY r.ID DESC`
    );
    res.render('reservations/index', {
      title: 'Reservations',
      reservations: result.rows,
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/reservations/new', async (req, res, next) => {
  try {
    const passengersResult = await db.execute('SELECT passId, fname, lname FROM passenger ORDER BY passId');
    const flightsResult = await db.execute('SELECT FlightNo FROM FLIGHT ORDER BY FlightNo');

    res.render('reservations/new', {
      title: 'Add Reservation',
      formData: {},
      passengers: passengersResult.rows,
      flights: flightsResult.rows,
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/reservations', async (req, res, next) => {
  try {
    const formData = req.body;
    const resId = toNullableNumber(formData.ID);
    const passengerId = toNullableNumber(formData.passengerID);

    if (!Number.isInteger(resId) || !Number.isInteger(passengerId) || !formData.FlightNo) {
      const passengersResult = await db.execute('SELECT passId, fname, lname FROM passenger ORDER BY passId');
      const flightsResult = await db.execute('SELECT FlightNo FROM FLIGHT ORDER BY FlightNo');

      return res.status(400).render('reservations/new', {
        title: 'Add Reservation',
        formData,
        passengers: passengersResult.rows,
        flights: flightsResult.rows,
        error: 'Reservation ID, Passenger, and Flight are required.'
      });
    }

    await db.execute(
      `INSERT INTO Reservations (ID, bookingDate, seatNumber, passengerID, FlightNo)
       VALUES (
        :ID,
        CASE WHEN :bookingDate IS NULL OR :bookingDate = '' THEN SYSDATE ELSE TO_DATE(:bookingDate, 'YYYY-MM-DD') END,
        :seatNumber,
        :passengerID,
        :FlightNo
       )`,
      {
        ID: resId,
        bookingDate: formData.bookingDate || null,
        seatNumber: formData.seatNumber || null,
        passengerID: passengerId,
        FlightNo: formData.FlightNo
      },
      { autoCommit: true }
    );

    return res.redirect('/reservations?message=Reservation%20created%20successfully');
  } catch (err) {
    const passengersResult = await db.execute('SELECT passId, fname, lname FROM passenger ORDER BY passId');
    const flightsResult = await db.execute('SELECT FlightNo FROM FLIGHT ORDER BY FlightNo');

    return res.status(400).render('reservations/new', {
      title: 'Add Reservation',
      formData: req.body,
      passengers: passengersResult.rows,
      flights: flightsResult.rows,
      error: mapDbError(err)
    });
  }
});

app.get('/reservations/:id', async (req, res, next) => {
  try {
    const resId = Number(req.params.id);
    const result = await db.execute(
      `SELECT r.*, p.fname, p.lname, p.email FROM Reservations r
       LEFT JOIN passenger p ON p.passId = r.passengerID
       WHERE r.ID = :resId`,
      { resId }
    );

    if (!result.rows.length) {
      return res.redirect('/reservations?error=Reservation%20not%20found');
    }

    return res.render('reservations/show', {
      title: 'Reservation Details',
      reservation: result.rows[0],
      message: req.query.message || null,
      error: req.query.error || null
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/reservations/:id/edit', async (req, res, next) => {
  try {
    const resId = Number(req.params.id);
    const resResult = await db.execute(
      'SELECT * FROM Reservations WHERE ID = :resId',
      { resId }
    );

    if (!resResult.rows.length) {
      return res.redirect('/reservations?error=Reservation%20not%20found');
    }

    const passengersResult = await db.execute('SELECT passId, fname, lname FROM passenger ORDER BY passId');
    const flightsResult = await db.execute('SELECT FlightNo FROM FLIGHT ORDER BY FlightNo');

    return res.render('reservations/edit', {
      title: 'Edit Reservation',
      formData: resResult.rows[0],
      passengers: passengersResult.rows,
      flights: flightsResult.rows,
      error: null
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/reservations/:id/edit', async (req, res, next) => {
  const resId = Number(req.params.id);
  const formData = req.body;
  const passengerId = toNullableNumber(formData.passengerID);

  try {
    const result = await db.execute(
      `UPDATE Reservations
       SET bookingDate = CASE WHEN :bookingDate IS NULL OR :bookingDate = '' THEN SYSDATE ELSE TO_DATE(:bookingDate, 'YYYY-MM-DD') END,
           seatNumber = :seatNumber,
           passengerID = :passengerID,
           FlightNo = :FlightNo
       WHERE ID = :resId`,
      {
        bookingDate: formData.bookingDate || null,
        seatNumber: formData.seatNumber || null,
        passengerID: passengerId,
        FlightNo: formData.FlightNo,
        resId
      },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/reservations?error=Reservation%20not%20found');
    }

    return res.redirect(`/reservations/${resId}?message=Reservation%20updated%20successfully`);
  } catch (err) {
    const passengersResult = await db.execute('SELECT passId, fname, lname FROM passenger ORDER BY passId');
    const flightsResult = await db.execute('SELECT FlightNo FROM FLIGHT ORDER BY FlightNo');

    return res.status(400).render('reservations/edit', {
      title: 'Edit Reservation',
      formData: { ...formData, ID: resId },
      passengers: passengersResult.rows,
      flights: flightsResult.rows,
      error: mapDbError(err)
    });
  }
});

app.post('/reservations/:id/delete', async (req, res) => {
  const resId = Number(req.params.id);

  try {
    const result = await db.execute(
      'DELETE FROM Reservations WHERE ID = :resId',
      { resId },
      { autoCommit: true }
    );

    if (!result.rowsAffected) {
      return res.redirect('/reservations?error=Reservation%20not%20found');
    }

    return res.redirect('/reservations?message=Reservation%20deleted%20successfully');
  } catch (err) {
    return res.redirect(`/reservations/${resId}?error=${encodeURIComponent(mapDbError(err))}`);
  }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', {
    title: 'Server Error',
    error: 'Something went wrong. Please try again.'
  });
});

async function start() {
  try {
    await db.initPool();
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

process.on('SIGINT', async () => {
  await db.closePool();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await db.closePool();
  process.exit(0);
});

start();