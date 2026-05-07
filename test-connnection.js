require('dotenv').config();
const db = require('./db');

async function test() {
  console.log("Attempting to talk to Oracle...");
  try {
    const sql = "SELECT 'Connection Successful!' AS status, TO_CHAR(SYSDATE, 'YYYY') AS year FROM DUAL";
    const result = await db.execute(sql);
    
    console.log(result.rows[0].STATUS); // Should print: Connection Successful!
    console.log("Current DB Year:", result.rows[0].YEAR);
  } catch (err) {
    console.log("Connection failed. Check your credentials!");
    console.log(err.message);
  } finally {
    await db.closePool();
  }
}

test();