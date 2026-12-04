// Insert ONE fake fall right now, to test the live dashboard (SSE) without
// ai-service. Local development only. See README.md "Test the live updates".
// Run: npm run db:fall:test                 (first bathroom of บ้านทดสอบ)
//      npm run db:fall:test -- <bathroomId> (a bathroom of your choice)

import { PrismaClient } from '@prisma/client'
import { createTestFall } from './test-falls.mjs'

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to create a fake fall with NODE_ENV=production.')
  process.exit(1)
}

const prisma = new PrismaClient()

async function main() {
  const arg = process.argv[2]
  const bathroom = arg
    ? await prisma.bathroom.findUnique({ where: { id: Number(arg) }, include: { house: true } })
    : await prisma.bathroom.findFirst({
        where: { rxMac: '02:00:00:00:00:01' },
        include: { house: true },
      })
  if (!bathroom) {
    console.error(
      arg ? `No bathroom with id ${arg}.` : 'No test bathroom. Run npm run db:seed:test first.'
    )
    process.exit(1)
  }
  const confidence = Math.round((0.75 + Math.random() * 0.23) * 100) / 100
  const event = await createTestFall(prisma, {
    bathroomId: bathroom.id,
    detectedAt: new Date(),
    confidence,
    seed: Date.now() % 100000,
  })
  console.log(
    `Fake fall #${event.id}: ${bathroom.name}, ${bathroom.house.name} (confidence ${confidence})`
  )
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
