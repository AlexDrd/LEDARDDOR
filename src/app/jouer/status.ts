export class HttpError extends Error {
  /** `detail` : message du serveur destiné à l'utilisateur, s'il y en a un. */
  constructor(public status: number, public detail?: string) {
    super(String(status))
  }
}

/** 'gone' : la ressource ou le jeton n'existe plus ; 'retry' : panne probablement passagère. */
export function classifyStatus(status: number): 'gone' | 'retry' {
  return [400, 401, 403, 404].includes(status) ? 'gone' : 'retry'
}

export function classifyError(e: unknown): 'gone' | 'retry' {
  return e instanceof HttpError ? classifyStatus(e.status) : 'retry'
}
