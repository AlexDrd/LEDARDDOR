import { runStoreContract } from '../store-contract'
import { MemoryGameStore } from '@/server/memory-store'

runStoreContract('MemoryGameStore', async () => new MemoryGameStore())
