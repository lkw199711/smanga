import { ajax } from './index'

export type DirectoryMigrationCheck = {
  available: boolean
  message: string
  source: { available: boolean; path: string; resolvedPath?: string; message: string }
  target: { available: boolean; path: string; resolvedPath?: string; message: string }
}

export type RecentDirectoryMigration = {
  sourcePath: string
  targetPath: string
  lastUsedAt: string
}

type DirectoryMigrationInput = {
  sourcePath: string
  targetPath: string
  mirrorDelete: boolean
  deleteSource: boolean
}

const systemToolsApi = {
  async recentDirectoryMigrations() {
    const response = await ajax.get('system-tools/directory-migration/recent')
    return response.data.data as RecentDirectoryMigration[]
  },

  async checkDirectoryMigration(input: DirectoryMigrationInput) {
    const response = await ajax.post('system-tools/directory-migration/check', input)
    return response.data.data as DirectoryMigrationCheck
  },

  async createDirectoryMigrationTarget(targetPath: string) {
    const response = await ajax.post('system-tools/directory-migration/target', { targetPath })
    return response.data.data as DirectoryMigrationCheck['target']
  },

  async createDirectoryMigration(input: DirectoryMigrationInput) {
    const response = await ajax.post('system-tools/directory-migration', input)
    return response.data.data as {
      jobId: string
      check: DirectoryMigrationCheck
      recentPaths?: RecentDirectoryMigration[] | null
    }
  },
}

export default systemToolsApi
