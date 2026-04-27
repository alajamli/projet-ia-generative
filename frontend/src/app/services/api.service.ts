import { Injectable, isDevMode } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

// ===== INTERFACES =====

export interface User {
  email: string;
  full_name: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface GenerateRequest {
  prompt: string;
}

export interface ImageRequest {
  prompt: string;
  style?: string;
}

export interface GenerateResponse {
  success: boolean;
  result: string;
}

export interface ChatHistory {
  id: number;
  prompt: string;
  response: string;
  type: string;
  created_at: string;
}

// ===== SERVICE =====

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  
  private baseUrl = isDevMode() 
    ? 'http://localhost:8000' 
    : 'https://projet-ia-generative.onrender.com';

  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();

  constructor(private http: HttpClient) {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      this.currentUserSubject.next(JSON.parse(savedUser));
    }
  }

  // ===== AUTHENTIFICATION =====

  signup(userData: any): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/auth/signup`, userData)
      .pipe(
        tap(res => this.handleAuth(res)),
        catchError(this.handleError)
      );
  }

  login(userData: any): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/auth/login`, userData)
      .pipe(
        tap(res => this.handleAuth(res)),
        catchError(this.handleError)
      );
  }

  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    this.currentUserSubject.next(null);
  }

  private handleAuth(res: TokenResponse): void {
    localStorage.setItem('token', res.access_token);
    localStorage.setItem('user', JSON.stringify(res.user));
    this.currentUserSubject.next(res.user);
  }

  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('token');
    return new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
  }

  // ===== GÉNÉRATION =====
  
  generateText(prompt: string): Observable<GenerateResponse> {
    return this.http.post<GenerateResponse>(
      `${this.baseUrl}/generate/text`,
      { prompt },
      { headers: this.getHeaders() }
    ).pipe(catchError(this.handleError));
  }

  generateImage(prompt: string, style: string = 'general'): Observable<GenerateResponse> {
    return this.http.post<GenerateResponse>(
      `${this.baseUrl}/generate/image`,
      { prompt, style },
      { headers: this.getHeaders() }
    ).pipe(catchError(this.handleError));
  }

  generateVideo(prompt: string): Observable<Blob> {
    return this.http.post(
      `${this.baseUrl}/generate/video`,
      { prompt },
      { responseType: 'blob', headers: this.getHeaders() }
    ).pipe(catchError(this.handleError));
  }

  // ===== HISTORIQUE =====

  getHistory(): Observable<ChatHistory[]> {
    return this.http.get<ChatHistory[]>(
      `${this.baseUrl}/history`,
      { headers: this.getHeaders() }
    ).pipe(catchError(this.handleError));
  }

  // ===== GESTION DES ERREURS =====
  
  private handleError(error: HttpErrorResponse) {
    let errorMessage = 'Une erreur est survenue';
    
    if (error.status === 0) {
      errorMessage = "Impossible de contacter le serveur. Vérifiez votre connexion ou l'URL de l'API.";
    } else if (error.error && error.error.detail) {
      errorMessage = typeof error.error.detail === 'string' 
        ? error.error.detail 
        : (error.error.detail.message || JSON.stringify(error.error.detail));
    } else {
      errorMessage = `Erreur ${error.status}: ${error.message}`;
    }
    
    console.error('API Error:', error);
    return throwError(() => new Error(errorMessage));
  }
}
