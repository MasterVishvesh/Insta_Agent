import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { pool, initializeDatabase } from './config/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

async function verifyDatabase() {
  try {
    console.log('Initializing database...');
    await initializeDatabase();
    
    console.log('\n=== Verifying Database Schema ===\n');
    
    // Check users table structure
    const usersColumns = await pool.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'users'
      ORDER BY ordinal_position
    `);
    
    console.log('✅ Users Table Columns:');
    usersColumns.rows.forEach(col => {
      console.log(`   - ${col.column_name}: ${col.data_type} (${col.is_nullable === 'YES' ? 'nullable' : 'not null'})`);
    });
    
    // Check content_history table
    const contentColumns = await pool.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'content_history'
      ORDER BY ordinal_position
    `);
    
    console.log('\n✅ Content History Table Columns:');
    contentColumns.rows.forEach(col => {
      console.log(`   - ${col.column_name}: ${col.data_type} (${col.is_nullable === 'YES' ? 'nullable' : 'not null'})`);
    });
    
    // Check constraints
    const constraints = await pool.query(`
      SELECT constraint_name, constraint_type
      FROM information_schema.table_constraints
      WHERE table_name IN ('users', 'content_history')
      ORDER BY table_name, constraint_type
    `);
    
    console.log('\n✅ Table Constraints:');
    constraints.rows.forEach(constraint => {
      console.log(`   - ${constraint.constraint_name}: ${constraint.constraint_type}`);
    });
    
    // Check indexes
    const indexes = await pool.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename IN ('users', 'content_history')
      ORDER BY tablename
    `);
    
    console.log('\n✅ Indexes:');
    indexes.rows.forEach(index => {
      console.log(`   - ${index.indexname}`);
    });
    
    // Count records
    const userCount = await pool.query('SELECT COUNT(*) as count FROM users');
    const contentCount = await pool.query('SELECT COUNT(*) as count FROM content_history');
    
    console.log('\n✅ Record Counts:');
    console.log(`   - Users: ${userCount.rows[0].count}`);
    console.log(`   - Content History: ${contentCount.rows[0].count}`);
    
    console.log('\n✅ Database verification complete! All tables are ready.');
    
    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error verifying database:', error);
    await pool.end();
    process.exit(1);
  }
}

verifyDatabase();

