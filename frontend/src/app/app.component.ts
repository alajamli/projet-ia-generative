import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService, GenerateResponse, User, ChatHistory } from './services/api.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  
  // ===== VARIABLES =====
  
  prompt: string = '';
  selectedType: 'text' | 'image' | 'video' = 'text';
  selectedStyle: string = 'general';
  
  result: string = '';
  videoUrl: string = '';
  
  isLoading: boolean = false;
  error: string = '';
  
  // Auth
  currentUser: User | null = null;
  showAuth: boolean = false;
  isLogin: boolean = true;
  authData = { email: '', password: '', full_name: '' };
  
  // Historique
  history: ChatHistory[] = [];
  showHistory: boolean = false;

  // Styles disponibles pour les images IA
  imageStyles = [
    { value: 'general', label: '🎨 Général' },
    { value: 'photo', label: '📷 Photo réaliste' },
    { value: 'art', label: '🖼️ Art digital' },
    { value: 'anime', label: '🎌 Anime' },
    { value: 'cinematic', label: '🎬 Cinématique' },
    { value: 'fantasy', label: '✨ Fantasy' },
    { value: 'realistic', label: '🔍 Ultra réaliste' }
  ];
  
  // ===== CONSTRUCTEUR =====
  
  constructor(private apiService: ApiService) { }

  ngOnInit(): void {
    this.apiService.currentUser$.subscribe(user => {
      this.currentUser = user;
      if (user) {
        this.loadHistory();
      }
    });
  }
  
  // ===== MÉTHODES AUTH =====

  toggleAuth(): void {
    this.showAuth = !this.showAuth;
  }

  switchAuthMode(): void {
    this.isLogin = !this.isLogin;
  }

  handleAuth(): void {
    this.isLoading = true;
    this.error = '';

    if (this.isLogin) {
      this.apiService.login({ email: this.authData.email, password: this.authData.password }).subscribe({
        next: () => {
          this.isLoading = false;
          this.showAuth = false;
        },
        error: (err) => {
          this.error = err.message;
          this.isLoading = false;
        }
      });
    } else {
      this.apiService.signup(this.authData).subscribe({
        next: () => {
          this.isLoading = false;
          this.showAuth = false;
        },
        error: (err) => {
          this.error = err.message;
          this.isLoading = false;
        }
      });
    }
  }

  logout(): void {
    this.apiService.logout();
    this.clearResults();
    this.history = [];
  }

  // ===== MÉTHODES GÉNÉRATION =====
  
  selectType(type: 'text' | 'image' | 'video'): void {
    this.selectedType = type;
    this.clearResults();
  }
  
  clearResults(): void {
    this.result = '';
    this.videoUrl = '';
    this.error = '';
  }
  
  generate(): void {
    if (!this.currentUser) {
      this.showAuth = true;
      return;
    }

    if (!this.prompt.trim()) {
      this.error = 'Veuillez entrer un prompt';
      return;
    }
    
    this.clearResults();
    this.isLoading = true;
    
    switch (this.selectedType) {
      case 'text':
        this.generateText();
        break;
      case 'image':
        this.generateImage();
        break;
      case 'video':
        this.generateVideo();
        break;
    }
  }
  
  private generateText(): void {
    this.apiService.generateText(this.prompt).subscribe({
      next: (response: GenerateResponse) => {
        this.result = response.result;
        this.isLoading = false;
        this.loadHistory();
      },
      error: (err) => {
        this.error = err.message;
        this.isLoading = false;
      }
    });
  }
  
  private generateImage(): void {
    this.apiService.generateImage(this.prompt, this.selectedStyle).subscribe({
      next: (response: GenerateResponse) => {
        this.result = response.result;
        this.isLoading = false;
        this.loadHistory();
      },
      error: (err) => {
        this.error = err.message;
        this.isLoading = false;
      }
    });
  }
  
  private generateVideo(): void {
    this.apiService.generateVideo(this.prompt).subscribe({
      next: (blob: Blob) => {
        this.videoUrl = URL.createObjectURL(blob);
        this.isLoading = false;
        this.loadHistory();
      },
      error: (err) => {
        this.error = err.message;
        this.isLoading = false;
      }
    });
  }

  // ===== HISTORIQUE =====

  loadHistory(): void {
    this.apiService.getHistory().subscribe({
      next: (history) => this.history = history,
      error: (err) => console.error('Erreur historique:', err)
    });
  }

  toggleHistory(): void {
    this.showHistory = !this.showHistory;
  }

  useHistoryItem(item: ChatHistory): void {
    this.prompt = item.prompt;
    this.selectedType = item.type as any;
    if (item.type === 'text' || item.type === 'image') {
      this.result = item.response;
    }
    this.showHistory = false;
  }
  
  download(): void {
    const a = document.createElement('a');
    
    if (this.selectedType === 'text' && this.result) {
      const blob = new Blob([this.result], { type: 'text/plain' });
      a.href = URL.createObjectURL(blob);
      a.download = 'generated_text.txt';
    } else if (this.selectedType === 'image' && this.result) {
      a.href = this.result;
      a.download = 'generated_image.png';
    } else if (this.selectedType === 'video' && this.videoUrl) {
      a.href = this.videoUrl;
      a.download = 'generated_video.mp4';
    }
    
    a.click();
  }
}
