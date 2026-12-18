import { writeFileSync } from 'node:fs'
import { rulebook } from './rulebook.ts'
writeFileSync('RULES.md', rulebook())
