const { PrismaClient } = require('@prisma/client');

/**
 * Singleton Prisma Client instance
 * Reused across controllers and services to avoid connection exhaustion
 */
const prisma = new PrismaClient();

module.exports = prisma;
