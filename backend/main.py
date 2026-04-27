from fastapi import FastAPI, HTTPException, Depends, status, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr
from typing import Optional, List
import os
from sqlalchemy.orm import Session
from datetime import datetime

# Importer les services
from services.text_service import generate_text
from services.image_service import generate_image
from services.video_service import generate_video
from services.auth_service import get_password_hash, verify_password, create_access_token, decode_access_token

# Importer la base de données
from models.database import engine, get_db, Base
from models.models import User, ChatHistory

# Créer les tables au démarrage
Base.metadata.create_all(bind=engine)

# Créer l'application
app = FastAPI(
    title="API IA Générative",
    description="API pour générer du texte, des images et des vidéos avec l'IA",
    version="1.1.0"
)

# ✅ CORS configuré pour accepter les requêtes de Vercel et du local
ALLOWED_ORIGINS = [
    os.getenv("FRONTEND_URL", "*"),
    "http://localhost:4200",
    "http://localhost:3000",
    "https://projet-ia-generative.vercel.app"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS if "*" not in ALLOWED_ORIGINS else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ===== MODÈLES DE DONNÉES Pydantic =====

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: dict

class PromptRequest(BaseModel):
    prompt: str

class ImageRequest(BaseModel):
    prompt: str
    style: Optional[str] = "general"

class GenerateResponse(BaseModel):
    success: bool
    result: str

class ChatHistoryResponse(BaseModel):
    id: int
    prompt: str
    response: str
    type: str
    created_at: datetime
    
    class Config:
        from_attributes = True

# ===== DÉPENDANCES D'AUTHENTIFICATION =====

async def get_current_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Non authentifié")
    
    token = authorization.split(" ")[1]
    payload = decode_access_token(token)
    
    if not payload:
        raise HTTPException(status_code=401, detail="Token invalide ou expiré")
    
    email = payload.get("sub")
    user = db.query(User).filter(User.email == email).first()
    
    if not user:
        raise HTTPException(status_code=401, detail="Utilisateur non trouvé")
    
    return user

# ===== ENDPOINTS AUTHENTIFICATION =====

@app.post("/auth/signup", response_model=Token)
async def signup(user_data: UserCreate, db: Session = Depends(get_db)):
    # Vérifier si l'utilisateur existe déjà
    db_user = db.query(User).filter(User.email == user_data.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")
    
    # Créer le nouvel utilisateur
    hashed_pwd = get_password_hash(user_data.password)
    new_user = User(
        email=user_data.email,
        hashed_password=hashed_pwd,
        full_name=user_data.full_name
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # Générer le token
    access_token = create_access_token(data={"sub": new_user.email})
    return {
        "access_token": access_token, 
        "token_type": "bearer",
        "user": {"email": new_user.email, "full_name": new_user.full_name}
    }

@app.post("/auth/login", response_model=Token)
async def login(user_data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == user_data.email).first()
    if not user or not verify_password(user_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")
    
    access_token = create_access_token(data={"sub": user.email})
    return {
        "access_token": access_token, 
        "token_type": "bearer",
        "user": {"email": user.email, "full_name": user.full_name}
    }

# ===== ENDPOINTS GÉNÉRATION =====

@app.get("/")
async def root():
    return {"message": "Bienvenue sur l'API IA Générative v1.1.0", "status": "online"}

@app.get("/health")
async def health():
    return {"status": "healthy"}

@app.post("/generate/text", response_model=GenerateResponse)
async def api_generate_text(
    request: PromptRequest, 
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        result = await generate_text(request.prompt)
        
        # Sauvegarder dans l'historique
        history = ChatHistory(
            prompt=request.prompt,
            response=result,
            type="text",
            user_id=current_user.id
        )
        db.add(history)
        db.commit()
        
        return GenerateResponse(success=True, result=result)
    except Exception as e:
        print(f"ERREUR BACKEND: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/generate/image", response_model=GenerateResponse)
async def api_generate_image(
    request: ImageRequest, 
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        result = await generate_image(request.prompt, request.style)
        
        # Sauvegarder dans l'historique
        history = ChatHistory(
            prompt=request.prompt,
            response=result, # URL base64
            type="image",
            user_id=current_user.id
        )
        db.add(history)
        db.commit()
        
        return GenerateResponse(success=True, result=result)
    except Exception as e:
        print(f"ERREUR BACKEND: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/generate/video")
async def api_generate_video(
    request: PromptRequest, 
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    try:
        video_path = await generate_video(request.prompt)
        
        # Sauvegarder dans l'historique (on stocke le prompt, mais pas le fichier binaire)
        history = ChatHistory(
            prompt=request.prompt,
            response="Vidéo générée",
            type="video",
            user_id=current_user.id
        )
        db.add(history)
        db.commit()
        
        return FileResponse(
            video_path,
            media_type="video/mp4",
            filename="generated_video.mp4"
        )
    except Exception as e:
        print(f"ERREUR BACKEND: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

# ===== ENDPOINTS HISTORIQUE =====

@app.get("/history", response_model=List[ChatHistoryResponse])
async def get_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(ChatHistory).filter(ChatHistory.user_id == current_user.id).order_by(ChatHistory.created_at.desc()).all()

# ===== LANCER LE SERVEUR =====

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
