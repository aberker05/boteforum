import { execSync } from 'node:child_process';

function runValidate(schemaPath, extraEnv = {}) {
  console.log(`[Prisma Validate] ${schemaPath} kontrol ediliyor...`);
  execSync(
    `node ./node_modules/prisma/build/index.js validate --schema=${schemaPath}`,
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        ...extraEnv,
      },
    }
  );
}

runValidate('prisma/schema.prisma', {
  DATABASE_URL: process.env.DATABASE_URL || 'file:./dev.db',
});

runValidate('prisma/schema.supabase.prisma', {
  DATABASE_URL: 'postgresql://ci:ci@localhost:5432/boteforum',
  DIRECT_URL: 'postgresql://ci:ci@localhost:5432/boteforum',
});
