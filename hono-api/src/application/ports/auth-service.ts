export interface AuthService {
  request(request: Request): Promise<Response>
  authenticate(authorization: string): Promise<number>
}
