import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { plannerChecklistItems } from './data/plannerChecklist';
import { 
  Users, 
  Truck, 
  Heart, 
  Palmtree, 
  Plus, 
  Trash2, 
  CheckCircle2, 
  Circle, 
  Phone, 
  MapPin,
  Calendar,
  DollarSign,
  FileText,
  Upload,
  ExternalLink,
  ClipboardList,
  Settings,
  Camera,
  Edit2,
  Home,
  ShoppingCart,
  Mail,
  Sparkles,
  Baby,
  User as UserIcon,
  BarChart3,
  PieChart,
  Music,
  LogOut,
  LogIn,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart as RePieChart,
  Pie
} from 'recharts';
import { 
  onAuthStateChanged, 
  signInWithPopup, 
  signOut, 
  User as FirebaseUser,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { 
  collection, 
  onSnapshot, 
  doc, 
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  orderBy,
  getDoc,
  writeBatch
} from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import firebaseConfig from '../firebase-applet-config.json';
import { cn } from './types';
import type { Vendor, Guest, HoneymoonItem, DecorationItem, ChecklistItem, WeddingConfig, HomeItem, Invitation, Child, BudgetItem, MusicItem } from './types';

// --- Error Handling ---
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function sanitizeForFirestore(data: any): any {
  if (data === null || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(v => sanitizeForFirestore(v));
  return Object.fromEntries(
    Object.entries(data)
      .filter(([_, v]) => v !== undefined)
      .map(([k, v]) => [k, sanitizeForFirestore(v)])
  );
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  // Ignore errors if we are in placeholder mode
  if (firebaseConfig.projectId === 'remixed-project-id') {
    console.warn(`Firestore ${operationType} ignored in Local Mode for path: ${path}`);
    return;
  }

  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: any }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      let errorMessage = "Algo deu errado.";
      try {
        const parsed = JSON.parse(this.state.error.message);
        if (parsed.error) errorMessage = `Erro de permissão: ${parsed.error}`;
      } catch (e) {
        errorMessage = this.state.error.message || errorMessage;
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-stone-50 p-6">
          <div className="card max-w-md w-full text-center space-y-4">
            <AlertCircle className="mx-auto text-red-500" size={48} />
            <h2 className="text-2xl font-serif">Ops! Ocorreu um erro</h2>
            <p className="text-stone-600">{errorMessage}</p>
            <button 
              onClick={() => window.location.reload()} 
              className="btn-primary w-full"
            >
              Recarregar Aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return '';
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<'cover' | 'wedding' | 'vendors' | 'guests' | 'honeymoon' | 'decoration' | 'checklist' | 'settings' | 'homeItems' | 'invitations' | 'budget' | 'music'>('cover');
  
  // State for data
  const [weddingConfig, setWeddingConfig] = useState<WeddingConfig>({
    brideName: 'Júlia',
    groomName: 'Kayky',
    weddingDate: '2027-03-20',
    weddingStyle: 'Tropical',
    weddingLocation: 'Balancê',
    titleFont: 'font-script',
    checklistPeriods: [
      '+ 12 meses', '12 meses', '11 meses', '10 meses', '9 meses', '8 meses', '7 meses', 
      '6 meses', '5 meses', '4 meses', '3 meses', '2 meses', 
      '1 mês', 'Semana do Casamento', 'Véspera', 'O Grande Dia', 'Lua de Mel', 'Pós-Casamento'
    ],
    budgetCategories: [
      'Noiva', 'Noivo', 'Alianças', 'Cerimônia e Recepção', 'Buffet', 'Papelaria', 'Lembrancinhas', 'Lua de Mel', 'Outros'
    ],
    vendorCategories: [
      "Local da Cerimônia",
      "Local da Recepção",
      "Buffet / Gastronomia",
      "Fotografia e Vídeo",
      "Decoração e Flores",
      "Música (DJ/Banda)",
      "Convites e Papelaria",
      "Bolo e Doces",
      "Trajes (Noiva/Noivo)",
      "Beleza (Cabelo/Maquiagem)",
      "Assessoria e Cerimonial",
      "Lembrancinhas",
      "Outros"
    ],
    homeCategories: [
      '+ 12 meses', '12 meses', '11 meses', '10 meses', '9 meses', '8 meses', '7 meses', 
      '6 meses', '5 meses', '4 meses', '3 meses', '2 meses', '1 mês'
    ],
    weddingStyles: [
      'Tropical', 'Clássico', 'Vintage', 'Rústico', 'Minimalista', 
      'Romântico', 'Mini Wedding', 'Boho', 'Praiano', 'Luxo'
    ],
    tabNames: {
      cover: 'Capa',
      wedding: 'Casamento',
      budget: 'Financeiro',
      checklist: 'Checklist',
      vendors: 'Fornecedores',
      guests: 'Convidados',
      music: 'Músicas',
      invitations: 'Convites',
      honeymoon: 'Lua de Mel',
      homeItems: 'Mercado',
      decoration: 'Ornamentação',
      settings: 'Ajustes'
    }
  });

  const [budget, setBudget] = useState<BudgetItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [honeymoon, setHoneymoon] = useState<HoneymoonItem[]>([]);
  const [decoration, setDecoration] = useState<DecorationItem[]>([]);
  const [music, setMusic] = useState<MusicItem[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [homeItems, setHomeItems] = useState<HomeItem[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Firestore Listeners
  useEffect(() => {
    if (!user || !isAuthReady) return;

    const userId = user.uid;

    // User Config
    const unsubConfig = onSnapshot(doc(db, 'users', userId), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.weddingConfig) {
          setWeddingConfig(data.weddingConfig);
        }
      } else {
        // Initialize user doc
        setDoc(doc(db, 'users', userId), {
          uid: userId,
          email: user.email,
          displayName: user.displayName,
          weddingConfig: sanitizeForFirestore(weddingConfig)
        }).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${userId}`));
      }
    }, (e) => handleFirestoreError(e, OperationType.GET, `users/${userId}`));

    // Collections
    const collections = [
      { name: 'vendors', setter: setVendors },
      { name: 'guests', setter: setGuests },
      { name: 'honeymoon', setter: setHoneymoon },
      { name: 'decoration', setter: setDecoration },
      { name: 'checklist', setter: setChecklist },
      { name: 'homeItems', setter: setHomeItems },
      { name: 'budget', setter: setBudget },
      { name: 'music', setter: setMusic },
      { name: 'invitations', setter: setInvitations }
    ];

    const unsubs = collections.map(({ name, setter }) => {
      const path = `users/${userId}/${name}`;
      return onSnapshot(collection(db, path), (snapshot) => {
        const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any));
        setter(items);
        
        // Auto-populate checklist if empty
        if (name === 'checklist' && items.length === 0 && isAuthReady) {
          const batch = writeBatch(db);
          plannerChecklistItems.forEach(item => {
            const newDocRef = doc(collection(db, `users/${userId}/checklist`));
            batch.set(newDocRef, { ...item, id: newDocRef.id });
          });
          batch.commit().catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${userId}/checklist`));
        }

        // Auto-populate budget if empty
        if (name === 'budget' && items.length === 0 && isAuthReady) {
          const budgetItem: BudgetItem = {
            id: crypto.randomUUID(),
            description: 'Orçamento Inicial',
            amount: 13000,
            paidAmount: 0,
            category: 'Outros',
            date: new Date().toISOString().split('T')[0],
            status: 'pending'
          };
          setDoc(doc(db, `users/${userId}/budget`, budgetItem.id), budgetItem)
            .catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${userId}/budget`));
        }
      }, (e) => handleFirestoreError(e, OperationType.LIST, path));
    });

    return () => {
      unsubConfig();
      unsubs.forEach(unsub => unsub());
    };
  }, [user, isAuthReady]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login error:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-wedding-cream">
        <Loader2 className="animate-spin text-wedding-rose" size={48} />
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const userId = user.uid;

  const tabs = [
    { id: 'cover', label: weddingConfig.tabNames?.cover || 'Capa', icon: Camera },
    { id: 'wedding', label: weddingConfig.tabNames?.wedding || 'Casamento', icon: Heart },
    { id: 'budget', label: weddingConfig.tabNames?.budget || 'Financeiro', icon: DollarSign },
    { id: 'checklist', label: weddingConfig.tabNames?.checklist || 'Checklist', icon: ClipboardList },
    { id: 'vendors', label: weddingConfig.tabNames?.vendors || 'Fornecedores', icon: Truck },
    { id: 'guests', label: weddingConfig.tabNames?.guests || 'Convidados', icon: Users },
    { id: 'music', label: weddingConfig.tabNames?.music || 'Músicas', icon: Music },
    { id: 'invitations', label: weddingConfig.tabNames?.invitations || 'Convites', icon: Mail },
    { id: 'honeymoon', label: weddingConfig.tabNames?.honeymoon || 'Lua de Mel', icon: Palmtree },
    { id: 'homeItems', label: weddingConfig.tabNames?.homeItems || 'Mercado', icon: ShoppingCart },
    { id: 'decoration', label: weddingConfig.tabNames?.decoration || 'Ornamentação', icon: Sparkles },
    { id: 'settings', label: weddingConfig.tabNames?.settings || 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-screen pb-24 bg-stone-50/50">
      {/* Logout Button in Settings or Header */}
      <div className="fixed top-4 right-4 z-50">
        <button 
          onClick={handleLogout}
          className="bg-white/80 backdrop-blur-md p-2 rounded-full shadow-md text-stone-500 hover:text-red-500 transition-all border border-stone-200"
          title="Sair"
        >
          <LogOut size={20} />
        </button>
      </div>

      {/* Header with Cover Photo */}
      <div className="relative h-80 md:h-[450px] w-full overflow-hidden">
        {weddingConfig.coverPhoto ? (
          <img 
            src={weddingConfig.coverPhoto} 
            className="w-full h-full object-cover" 
            alt="Wedding Cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-full h-full bg-wedding-rose/10 flex items-center justify-center">
            <Camera className="text-wedding-rose/20" size={48} />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-white/80 via-transparent to-transparent" />
        
        <div className="absolute bottom-12 left-0 right-0 px-6 flex flex-col items-center text-center text-black">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <h1 className={cn("text-4xl md:text-7xl mb-3", weddingConfig.titleFont || "font-script")}>
              {weddingConfig.brideName} & {weddingConfig.groomName}
            </h1>
            <p className="text-lg md:text-2xl italic serif opacity-90 mb-4">
              {formatDate(weddingConfig.weddingDate)} • {weddingConfig.weddingLocation && `${weddingConfig.weddingLocation} • `} Estilo {weddingConfig.weddingStyle}
            </p>
            <Countdown targetDate={weddingConfig.weddingDate} />
          </motion.div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-6 mt-24 relative z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.3 }}
          >
            {activeTab === 'cover' && (
              <CoverTab config={weddingConfig} />
            )}
            {activeTab === 'wedding' && (
              <WeddingTab 
                title={weddingConfig.tabNames?.wedding || 'Nosso Casamento'}
                config={weddingConfig} 
                invitations={invitations} 
                guests={guests} 
              />
            )}
            {activeTab === 'budget' && (
              <BudgetTab 
                userId={userId}
                title={weddingConfig.tabNames?.budget || 'Financeiro'}
                budget={budget} 
                categories={weddingConfig.budgetCategories || []} 
              />
            )}
            {activeTab === 'checklist' && (
              <ChecklistTab 
                userId={userId}
                title={weddingConfig.tabNames?.checklist || 'Checklist'}
                checklist={checklist} 
                periods={weddingConfig.checklistPeriods || []} 
              />
            )}
            {activeTab === 'vendors' && (
              <VendorsTab 
                userId={userId}
                title={weddingConfig.tabNames?.vendors || 'Fornecedores'}
                vendors={vendors} 
                categories={weddingConfig.vendorCategories || []} 
              />
            )}
            {activeTab === 'guests' && (
              <GuestsTab 
                userId={userId}
                title={weddingConfig.tabNames?.guests || 'Convidados'}
                guests={guests} 
              />
            )}
            {activeTab === 'honeymoon' && (
              <HoneymoonTab 
                userId={userId}
                title={weddingConfig.tabNames?.honeymoon || 'Lua de Mel'}
                honeymoon={honeymoon} 
              />
            )}
            {activeTab === 'invitations' && (
              <InvitationsTab 
                userId={userId}
                title={weddingConfig.tabNames?.invitations || 'Convites'}
                invitations={invitations} 
                guests={guests} 
              />
            )}
            {activeTab === 'homeItems' && (
              <HomeItemsTab 
                userId={userId}
                title={weddingConfig.tabNames?.homeItems || 'Mercado'}
                homeItems={homeItems} 
                categories={weddingConfig.homeCategories || []} 
              />
            )}
            {activeTab === 'decoration' && (
              <DecorationTab 
                userId={userId}
                title={weddingConfig.tabNames?.decoration || 'Ornamentação'}
                decoration={decoration} 
              />
            )}
            {activeTab === 'music' && (
              <MusicTab 
                userId={userId}
                title={weddingConfig.tabNames?.music || 'Músicas'}
                music={music} 
              />
            )}
            {activeTab === 'settings' && (
              <SettingsTab 
                userId={userId}
                title={weddingConfig.tabNames?.settings || 'Ajustes'}
                config={weddingConfig} 
                setConfig={setWeddingConfig} 
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white/80 backdrop-blur-md border border-stone-200 rounded-full px-4 py-2 shadow-xl flex items-center gap-2 z-50 max-w-[95vw] overflow-x-auto no-scrollbar whitespace-nowrap">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-full transition-all flex-shrink-0",
                isActive ? "bg-wedding-rose/10 text-wedding-rose" : "text-stone-500 hover:bg-stone-100"
              )}
            >
              <Icon size={18} />
              <span className={cn("text-sm font-medium", !isActive && "hidden md:inline")}>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-wedding-cream p-6">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="card max-w-md w-full text-center space-y-8 py-12"
      >
        <div className="space-y-2">
          <div className="w-20 h-20 bg-wedding-rose/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Heart className="text-wedding-rose" size={40} />
          </div>
          <h1 className="text-4xl font-script text-stone-800">Amor & Planejamento</h1>
          <p className="text-stone-500 serif italic">Organize o seu grande dia com tranquilidade</p>
        </div>

        <div className="space-y-4">
          <button 
            onClick={onLogin}
            className="w-full flex items-center justify-center gap-3 bg-white border border-stone-200 px-6 py-3 rounded-xl hover:bg-stone-50 transition-all shadow-sm font-medium text-stone-700"
          >
            <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5" />
            Entrar com Google
          </button>
          
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-stone-200"></span>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-stone-400">Ou use seu email</span>
            </div>
          </div>

          <EmailLoginForm />
        </div>

        <p className="text-[10px] text-stone-400 uppercase tracking-widest">
          Seu planejamento seguro na nuvem
        </p>
      </motion.div>
    </div>
  );
}

function EmailLoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, email, password);
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-left">
      <div>
        <label className="text-[10px] font-bold uppercase text-stone-400 ml-1">Email</label>
        <input 
          type="email" 
          className="input-field" 
          value={email} 
          onChange={e => setEmail(e.target.value)} 
          required 
        />
      </div>
      <div>
        <label className="text-[10px] font-bold uppercase text-stone-400 ml-1">Senha</label>
        <input 
          type="password" 
          className="input-field" 
          value={password} 
          onChange={e => setPassword(e.target.value)} 
          required 
        />
      </div>
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
      <button 
        type="submit" 
        disabled={loading}
        className="w-full btn-primary py-3 mt-2 flex items-center justify-center gap-2"
      >
        {loading && <Loader2 className="animate-spin" size={18} />}
        {isRegistering ? 'Criar Conta' : 'Entrar'}
      </button>
      <button 
        type="button"
        onClick={() => setIsRegistering(!isRegistering)}
        className="w-full text-stone-500 text-sm hover:underline"
      >
        {isRegistering ? 'Já tem conta? Entre aqui' : 'Não tem conta? Cadastre-se'}
      </button>
    </form>
  );
}

function InvitationsTab({ userId, title, invitations, guests }: { userId: string, title: string, invitations: Invitation[], guests: Guest[] }) {
  const [subTab, setSubTab] = useState<'printed' | 'box'>('printed');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<Partial<Invitation>>({});
  const [newItem, setNewItem] = useState<Partial<Invitation>>({
    type: subTab,
    quantity: 1,
    individualInvitations: 0,
    price: 0,
    status: 'pending',
    isOnline: false,
    recipientName: '',
    deliveryDate: ''
  });

  useEffect(() => {
    setNewItem(prev => ({ ...prev, type: subTab }));
  }, [subTab]);

  const addItem = async () => {
    if (!newItem.recipient) return;
    
    // If it's a printed invitation, we usually only need 1 main invitation per recipient
    const quantity = subTab === 'printed' ? 1 : (newItem.quantity || 1);
    const price = subTab === 'printed' ? 0 : (newItem.price || 0);

    const item: Invitation = {
      id: crypto.randomUUID(),
      type: subTab,
      recipient: newItem.recipient || '',
      recipientName: newItem.recipientName,
      individualInvitations: newItem.individualInvitations || 0,
      quantity,
      price,
      status: 'pending',
      isOnline: newItem.isOnline || false,
      deliveryDate: newItem.deliveryDate,
      notes: newItem.notes
    };

    try {
      await setDoc(doc(db, `users/${userId}/invitations`, item.id), sanitizeForFirestore(item));
      setNewItem({ 
        type: subTab, 
        quantity: 1, 
        individualInvitations: 0, 
        price: 0, 
        status: 'pending', 
        isOnline: false,
        recipientName: '',
        deliveryDate: ''
      });
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/invitations/${item.id}`);
    }
  };

  const saveEdit = async () => {
    if (!editItem.recipient || !editingId) return;
    const updatedItem = {
      ...editItem,
      recipient: editItem.recipient || '',
      recipientName: editItem.recipientName,
      individualInvitations: editItem.individualInvitations || 0,
      quantity: editItem.quantity || 1,
      price: editItem.price || 0,
      isOnline: editItem.isOnline || false,
      deliveryDate: editItem.deliveryDate,
      notes: editItem.notes
    };

    try {
      await updateDoc(doc(db, `users/${userId}/invitations`, editingId), sanitizeForFirestore(updatedItem));
      setEditingId(null);
      setEditItem({});
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/invitations/${editingId}`);
    }
  };

  const startEditing = (item: Invitation) => {
    setEditingId(item.id);
    setEditItem(item);
    setIsAdding(false);
  };

  const handleRecipientChange = (val: string, isEditing = false) => {
    const target = isEditing ? editItem : newItem;
    const setter = isEditing ? setEditItem : setNewItem;
    
    const guest = guests.find(g => g.name === val);
    if (guest && subTab === 'printed') {
      setter(prev => ({ 
        ...prev, 
        recipient: val, 
        individualInvitations: 1 + (guest.spouseName ? 1 : 0) + (guest.childrenCount || 0)
      }));
    } else {
      setter(prev => ({ ...prev, recipient: val }));
    }
  };

  const removeItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/invitations`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/invitations/${id}`);
    }
  };

  const updateStatus = async (id: string, status: Invitation['status']) => {
    try {
      await updateDoc(doc(db, `users/${userId}/invitations`, id), { status });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/invitations/${id}`);
    }
  };

  const filteredItems = invitations.filter(i => i.type === subTab);
  
  const boxRecipients = ['Padrinhos', 'Pais', 'Avós', 'Damas', 'Pajens', 'Celebrante', 'Outros'];

  const totalPrinted = invitations.filter(i => i.type === 'printed').length;
  const totalBoxes = invitations.filter(i => i.type === 'box').length;
  const pendingPrinted = invitations.filter(i => i.type === 'printed' && i.status === 'pending').length;
  const pendingBoxes = invitations.filter(i => i.type === 'box' && i.status === 'pending').length;
  const totalPending = pendingPrinted + pendingBoxes;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Gestão de convites impressos e especiais</p>
        </div>
        <button onClick={() => setIsAdding(!isAdding)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar Convite'}
        </button>
      </div>

      {/* Invitations Summary Panel */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card flex flex-col items-center text-center py-4 border-l-4 border-l-wedding-rose">
          <div className="text-2xl font-serif text-stone-800">{totalPrinted}</div>
          <div className="text-[10px] uppercase tracking-widest text-stone-500 font-bold">Convites Impressos</div>
        </div>
        <div className="card flex flex-col items-center text-center py-4 border-l-4 border-l-wedding-gold">
          <div className="text-2xl font-serif text-stone-800">{totalBoxes}</div>
          <div className="text-[10px] uppercase tracking-widest text-stone-500 font-bold">Convites Caixa</div>
        </div>
        <div className="card flex flex-col items-center text-center py-4 border-l-4 border-l-yellow-400">
          <div className="text-2xl font-serif text-yellow-600">{totalPending}</div>
          <div className="text-[10px] uppercase tracking-widest text-stone-500 font-bold">Total a Entregar</div>
          <div className="text-[8px] text-yellow-500 mt-1">
            {pendingPrinted} impressos • {pendingBoxes} caixas
          </div>
        </div>
      </div>

      <div className="flex gap-4 border-b border-stone-200">
        <button 
          onClick={() => setSubTab('printed')}
          className={cn(
            "pb-2 px-4 transition-all relative",
            subTab === 'printed' ? "text-wedding-rose font-medium" : "text-stone-400"
          )}
        >
          Impressos
          {subTab === 'printed' && <motion.div layoutId="subtab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-wedding-rose" />}
        </button>
        <button 
          onClick={() => setSubTab('box')}
          className={cn(
            "pb-2 px-4 transition-all relative",
            subTab === 'box' ? "text-wedding-rose font-medium" : "text-stone-400"
          )}
        >
          Convites Caixa
          {subTab === 'box' && <motion.div layoutId="subtab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-wedding-rose" />}
        </button>
      </div>

      {isAdding && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 rounded-2xl shadow-md border border-stone-100 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                {subTab === 'printed' ? 'Nome do Convidado' : 'Destinatário'}
              </label>
              {subTab === 'box' ? (
                <select 
                  className="w-full p-2 border rounded-lg"
                  value={newItem.recipient || ''}
                  onChange={e => setNewItem({ ...newItem, recipient: e.target.value })}
                >
                  <option value="">Selecione...</option>
                  {boxRecipients.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              ) : (
                <>
                  <input 
                    type="text" 
                    list="guest-list"
                    className="w-full p-2 border rounded-lg"
                    value={newItem.recipient || ''}
                    onChange={e => handleRecipientChange(e.target.value)}
                    placeholder="Digite o nome do convidado"
                  />
                  <datalist id="guest-list">
                    {guests.map(g => <option key={g.id} value={g.name} />)}
                  </datalist>
                </>
              )}
            </div>
            {subTab === 'printed' && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Convites Individuais</label>
                <input 
                  type="number" 
                  className="w-full p-2 border rounded-lg"
                  value={newItem.individualInvitations}
                  onChange={e => setNewItem({ ...newItem, individualInvitations: parseInt(e.target.value) })}
                />
              </div>
            )}
            {subTab === 'box' && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Nome de quem irá receber</label>
                <input 
                  type="text" 
                  className="w-full p-2 border rounded-lg"
                  value={newItem.recipientName || ''}
                  onChange={e => setNewItem({ ...newItem, recipientName: e.target.value })}
                  placeholder="Ex: Tio João e Tia Maria"
                />
              </div>
            )}
            {subTab === 'box' && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Data de Entrega</label>
                <input 
                  type="date" 
                  className="w-full p-2 border rounded-lg"
                  value={newItem.deliveryDate || ''}
                  onChange={e => setNewItem({ ...newItem, deliveryDate: e.target.value })}
                />
              </div>
            )}
            {subTab === 'box' && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">Quantidade de Caixas</label>
                <input 
                  type="number" 
                  className="w-full p-2 border rounded-lg"
                  value={newItem.quantity}
                  onChange={e => setNewItem({ ...newItem, quantity: parseInt(e.target.value) })}
                />
              </div>
            )}
            {subTab === 'printed' && (
              <div className="md:col-span-2 flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="w-4 h-4 rounded border-stone-300 text-wedding-rose focus:ring-wedding-rose"
                    checked={newItem.isOnline}
                    onChange={e => setNewItem({ ...newItem, isOnline: e.target.checked })}
                  />
                  <span className="text-sm font-medium text-stone-700">Convite Online?</span>
                </label>
              </div>
            )}
            <div className={cn(subTab === 'printed' ? "md:col-span-2" : "")}>
              <label className="block text-sm font-medium text-stone-700 mb-1">Observações</label>
              <input 
                type="text" 
                className="w-full p-2 border rounded-lg"
                value={newItem.notes || ''}
                onChange={e => setNewItem({ ...newItem, notes: e.target.value })}
                placeholder="Ex: Papel linho, fita verde"
              />
            </div>
          </div>
          <button onClick={addItem} className="w-full btn-primary py-3">Salvar Convite</button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {filteredItems.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-stone-200">
            <Mail className="mx-auto text-stone-300 mb-4" size={48} />
            <p className="text-stone-400 italic">Nenhum convite {subTab === 'printed' ? 'impresso' : 'caixa'} cadastrado.</p>
          </div>
        ) : (
          filteredItems.map(item => (
            <div key={item.id}>
              {editingId === item.id ? (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white p-6 rounded-2xl shadow-md border border-wedding-rose/30 bg-wedding-rose/5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-stone-700 mb-1">
                        {subTab === 'printed' ? 'Nome do Convidado' : 'Destinatário'}
                      </label>
                      {subTab === 'box' ? (
                        <select 
                          className="w-full p-2 border rounded-lg"
                          value={editItem.recipient || ''}
                          onChange={e => setEditItem({ ...editItem, recipient: e.target.value })}
                        >
                          <option value="">Selecione...</option>
                          {boxRecipients.map(r => <option key={r} value={r}>{r}</option>)}
                        </select>
                      ) : (
                        <>
                          <input 
                            type="text" 
                            list="edit-guest-list"
                            className="w-full p-2 border rounded-lg"
                            value={editItem.recipient || ''}
                            onChange={e => handleRecipientChange(e.target.value, true)}
                          />
                          <datalist id="edit-guest-list">
                            {guests.map(g => <option key={g.id} value={g.name} />)}
                          </datalist>
                        </>
                      )}
                    </div>
                    {subTab === 'printed' && (
                      <div>
                        <label className="block text-sm font-medium text-stone-700 mb-1">Convites Individuais</label>
                        <input 
                          type="number" 
                          className="w-full p-2 border rounded-lg"
                          value={editItem.individualInvitations}
                          onChange={e => setEditItem({ ...editItem, individualInvitations: parseInt(e.target.value) })}
                        />
                      </div>
                    )}
                    {subTab === 'box' && (
                      <div>
                        <label className="block text-sm font-medium text-stone-700 mb-1">Nome de quem irá receber</label>
                        <input 
                          type="text" 
                          className="w-full p-2 border rounded-lg"
                          value={editItem.recipientName || ''}
                          onChange={e => setEditItem({ ...editItem, recipientName: e.target.value })}
                        />
                      </div>
                    )}
                    {subTab === 'box' && (
                      <div>
                        <label className="block text-sm font-medium text-stone-700 mb-1">Data de Entrega</label>
                        <input 
                          type="date" 
                          className="w-full p-2 border rounded-lg"
                          value={editItem.deliveryDate || ''}
                          onChange={e => setEditItem({ ...editItem, deliveryDate: e.target.value })}
                        />
                      </div>
                    )}
                    {subTab === 'box' && (
                      <div>
                        <label className="block text-sm font-medium text-stone-700 mb-1">Quantidade de Caixas</label>
                        <input 
                          type="number" 
                          className="w-full p-2 border rounded-lg"
                          value={editItem.quantity}
                          onChange={e => setEditItem({ ...editItem, quantity: parseInt(e.target.value) })}
                        />
                      </div>
                    )}
                    {subTab === 'printed' && (
                      <div className="md:col-span-2 flex items-center gap-4">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded border-stone-300 text-wedding-rose focus:ring-wedding-rose"
                            checked={editItem.isOnline}
                            onChange={e => setEditItem({ ...editItem, isOnline: e.target.checked })}
                          />
                          <span className="text-sm font-medium text-stone-700">Convite Online?</span>
                        </label>
                      </div>
                    )}
                    <div className={cn(subTab === 'printed' ? "md:col-span-2" : "")}>
                      <label className="block text-sm font-medium text-stone-700 mb-1">Observações</label>
                      <input 
                        type="text" 
                        className="w-full p-2 border rounded-lg"
                        value={editItem.notes || ''}
                        onChange={e => setEditItem({ ...editItem, notes: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={saveEdit} className="btn-primary flex-1">Salvar Alterações</button>
                    <button onClick={() => setEditingId(null)} className="px-4 py-2 border border-stone-200 rounded-xl text-stone-500 hover:bg-stone-50 transition-all">Cancelar</button>
                  </div>
                </motion.div>
              ) : (
                <div className="bg-white p-5 rounded-xl shadow-sm border border-stone-100 flex items-center justify-between group">
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                    <div className="md:col-span-2">
                      <div className="flex items-center gap-3 mb-1">
                        <h3 className="font-medium text-stone-800">
                          {item.recipient}
                          {item.recipientName && <span className="text-stone-400 font-normal ml-2">• {item.recipientName}</span>}
                        </h3>
                        {item.isOnline && (
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">
                            Online
                          </span>
                        )}
                      </div>
                      {item.notes && <p className="text-xs text-stone-400 italic">{item.notes}</p>}
                    </div>

                    <div className="flex flex-col">
                      <span className="text-[10px] uppercase tracking-widest text-stone-400 mb-1">
                        {item.type === 'printed' ? 'Individuais' : 'Qtd'}
                      </span>
                      <span className="text-sm font-serif text-stone-700">
                        {item.type === 'printed' ? (item.individualInvitations || 0) : item.quantity}
                      </span>
                    </div>

                    <div className="flex flex-col">
                      <span className="text-[10px] uppercase tracking-widest text-stone-400 mb-1">
                        {item.type === 'printed' ? 'Status' : 'Data Entrega'}
                      </span>
                      {item.type === 'printed' ? (
                        <span className={cn(
                          "text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full w-fit",
                          item.status === 'delivered' ? "bg-green-100 text-green-700" :
                          item.status === 'ordered' ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"
                        )}>
                          {item.status === 'delivered' ? 'Entregue' : item.status === 'ordered' ? 'Encomendado' : 'Pendente'}
                        </span>
                      ) : (
                        <span className="text-sm font-serif text-stone-700">
                          {item.deliveryDate ? new Date(item.deliveryDate).toLocaleDateString('pt-BR') : '-'}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 ml-4">
                    {item.type === 'box' && (
                      <span className={cn(
                        "text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full",
                        item.status === 'delivered' ? "bg-green-100 text-green-700" :
                        item.status === 'ordered' ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"
                      )}>
                        {item.status === 'delivered' ? 'Entregue' : item.status === 'ordered' ? 'Encomendado' : 'Pendente'}
                      </span>
                    )}
                    <button 
                      onClick={() => startEditing(item)}
                      className="text-stone-300 hover:text-wedding-gold transition-colors p-1"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button 
                      onClick={() => updateStatus(item.id, item.status === 'delivered' ? 'pending' : 'delivered')}
                      className={cn(
                        "p-1.5 rounded-full transition-colors",
                        item.status === 'delivered' ? "text-green-600 bg-green-50" : "text-red-400 bg-red-50"
                      )}
                      title={item.status === 'delivered' ? "Marcar como Pendente" : "Marcar como Entregue"}
                    >
                      <CheckCircle2 size={20} />
                    </button>
                    <select 
                      className="text-xs border rounded p-1 bg-stone-50"
                      value={item.status}
                      onChange={(e) => updateStatus(item.id, e.target.value as any)}
                    >
                      <option value="pending">Pendente</option>
                      <option value="ordered">Encomendado</option>
                      <option value="delivered">Entregue</option>
                    </select>
                    <button 
                      onClick={() => removeItem(item.id)}
                      className="text-stone-300 hover:text-red-500 transition-colors p-1"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function HomeItemsTab({ userId, title, homeItems, categories }: { userId: string, title: string, homeItems: HomeItem[], categories: string[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<Partial<HomeItem>>({});
  const [newItem, setNewItem] = useState<Partial<HomeItem>>({
    quantity: 1,
    price: 0,
    category: categories[0] || 'Geral',
    purchased: false
  });

  useEffect(() => {
    if (!newItem.category && categories.length > 0) {
      setNewItem(prev => ({ ...prev, category: categories[0] }));
    }
  }, [categories]);

  const addItem = async () => {
    if (!newItem.name) return;
    const item: HomeItem = {
      id: crypto.randomUUID(),
      name: newItem.name || '',
      quantity: newItem.quantity || 1,
      price: newItem.price || 0,
      category: newItem.category || 'Geral',
      purchased: false,
      location: newItem.location || ''
    };

    try {
      await setDoc(doc(db, `users/${userId}/homeItems`, item.id), sanitizeForFirestore(item));
      setNewItem({ quantity: 1, price: 0, category: categories[0] || 'Geral', purchased: false, location: '' });
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/homeItems/${item.id}`);
    }
  };

  const saveEdit = async () => {
    if (!editItem.name || !editingId) return;
    const updatedItem = {
      ...editItem,
      name: editItem.name || '',
      quantity: editItem.quantity || 1,
      price: editItem.price || 0,
      category: editItem.category || 'Geral',
      location: editItem.location || ''
    };

    try {
      await updateDoc(doc(db, `users/${userId}/homeItems`, editingId), sanitizeForFirestore(updatedItem));
      setEditingId(null);
      setEditItem({});
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/homeItems/${editingId}`);
    }
  };

  const startEditing = (item: HomeItem) => {
    setEditingId(item.id);
    setEditItem(item);
    setIsAdding(false);
  };

  const togglePurchased = async (item: HomeItem) => {
    try {
      await updateDoc(doc(db, `users/${userId}/homeItems`, item.id), { purchased: !item.purchased });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/homeItems/${item.id}`);
    }
  };

  const removeItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/homeItems`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/homeItems/${id}`);
    }
  };

  const totalCost = homeItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const purchasedCost = homeItems.filter(i => i.purchased).reduce((acc, item) => acc + (item.price * item.quantity), 0);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Planejamento de compras mês a mês para o novo lar</p>
        </div>
        <button onClick={() => setIsAdding(!isAdding)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar Item'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-stone-100">
          <p className="text-sm text-stone-500 uppercase tracking-wider mb-1">Total Estimado</p>
          <p className="text-3xl font-medium text-stone-800">R$ {totalCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
        <div className="bg-wedding-rose/5 p-6 rounded-2xl shadow-sm border border-wedding-rose/10">
          <p className="text-sm text-wedding-rose/60 uppercase tracking-wider mb-1">Já Comprado</p>
          <p className="text-3xl font-medium text-wedding-rose">R$ {purchasedCost.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
      </div>

      {isAdding && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 rounded-2xl shadow-md border border-stone-100 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Nome do Item</label>
              <input 
                type="text" 
                className="w-full p-2 border rounded-lg"
                value={newItem.name || ''}
                onChange={e => setNewItem({ ...newItem, name: e.target.value })}
                placeholder="Ex: Jogo de Panelas"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Categoria</label>
              <select 
                className="w-full p-2 border rounded-lg"
                value={newItem.category}
                onChange={e => setNewItem({ ...newItem, category: e.target.value })}
              >
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Quantidade</label>
              <input 
                type="number" 
                className="w-full p-2 border rounded-lg"
                value={newItem.quantity}
                onChange={e => setNewItem({ ...newItem, quantity: parseInt(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Preço Unitário (R$)</label>
              <input 
                type="number" 
                className="w-full p-2 border rounded-lg"
                value={newItem.price}
                onChange={e => setNewItem({ ...newItem, price: parseFloat(e.target.value) })}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-stone-700 mb-1">Onde encontrar / Link</label>
              <input 
                type="text" 
                className="w-full p-2 border rounded-lg"
                value={newItem.location || ''}
                onChange={e => setNewItem({ ...newItem, location: e.target.value })}
                placeholder="Ex: Loja X, Link do site..."
              />
            </div>
          </div>
          <button onClick={addItem} className="w-full btn-primary py-3">Salvar Item</button>
        </motion.div>
      )}

      <div className="space-y-4">
        {homeItems.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-stone-200">
            <ShoppingCart className="mx-auto text-stone-300 mb-4" size={48} />
            <p className="text-stone-400 italic">Sua lista de casa está vazia. Comece a planejar seu enxoval!</p>
          </div>
        ) : (
          homeItems.map(item => (
            <div key={item.id}>
              {editingId === item.id ? (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white p-6 rounded-2xl shadow-md border border-wedding-rose/30 bg-wedding-rose/5 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-stone-700 mb-1">Nome do Item</label>
                      <input 
                        type="text" 
                        className="w-full p-2 border rounded-lg"
                        value={editItem.name || ''}
                        onChange={e => setEditItem({ ...editItem, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-700 mb-1">Categoria</label>
                      <select 
                        className="w-full p-2 border rounded-lg"
                        value={editItem.category}
                        onChange={e => setEditItem({ ...editItem, category: e.target.value })}
                      >
                        {categories.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-700 mb-1">Quantidade</label>
                      <input 
                        type="number" 
                        className="w-full p-2 border rounded-lg"
                        value={editItem.quantity}
                        onChange={e => setEditItem({ ...editItem, quantity: parseInt(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-stone-700 mb-1">Preço Unitário (R$)</label>
                      <input 
                        type="number" 
                        className="w-full p-2 border rounded-lg"
                        value={editItem.price}
                        onChange={e => setEditItem({ ...editItem, price: parseFloat(e.target.value) })}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-stone-700 mb-1">Onde encontrar / Link</label>
                      <input 
                        type="text" 
                        className="w-full p-2 border rounded-lg"
                        value={editItem.location || ''}
                        onChange={e => setEditItem({ ...editItem, location: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={saveEdit} className="btn-primary flex-1">Salvar Alterações</button>
                    <button onClick={() => setEditingId(null)} className="px-4 py-2 border border-stone-200 rounded-xl text-stone-500 hover:bg-stone-50 transition-all">Cancelar</button>
                  </div>
                </motion.div>
              ) : (
                <div className="bg-white p-4 rounded-xl shadow-sm border border-stone-100 flex items-center justify-between group">
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => togglePurchased(item)}
                      className={cn(
                        "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors",
                        item.purchased ? "bg-wedding-rose border-wedding-rose text-white" : "border-stone-300"
                      )}
                    >
                      {item.purchased && <CheckCircle2 size={14} />}
                    </button>
                    <div>
                      <h3 className={cn("font-medium", item.purchased ? "text-stone-400 line-through" : "text-stone-800")}>
                        {item.name}
                      </h3>
                      <div className="flex items-center gap-3 text-xs text-stone-500">
                        <span className="bg-stone-100 px-2 py-0.5 rounded-full">{item.category}</span>
                        <span>Qtd: {item.quantity}</span>
                        <span>R$ {(item.price * item.quantity).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                        {item.location && (
                          <span className="flex items-center gap-1 text-wedding-gold">
                            <MapPin size={10} /> {item.location}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => startEditing(item)}
                      className="text-stone-300 hover:text-wedding-gold transition-colors p-1"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button 
                      onClick={() => removeItem(item.id)}
                      className="text-stone-300 hover:text-red-500 transition-colors p-1"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function SettingsTab({ userId, title, config, setConfig }: { userId: string, title: string, config: WeddingConfig, setConfig: React.Dispatch<React.SetStateAction<WeddingConfig>> }) {
  const updateConfig = async (newConfig: WeddingConfig) => {
    setConfig(newConfig);
    try {
      await updateDoc(doc(db, 'users', userId), {
        weddingConfig: sanitizeForFirestore(newConfig)
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>, field: keyof WeddingConfig) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      updateConfig({ ...config, [field]: reader.result as string });
    };
    reader.readAsDataURL(file);
  };

  const removePhoto = (field: keyof WeddingConfig) => {
    const newConfig = { ...config };
    delete newConfig[field];
    updateConfig(newConfig);
  };

  const updateList = (field: keyof WeddingConfig, newList: string[]) => {
    updateConfig({ ...config, [field]: newList });
  };

  const exportData = () => {
    const dataStr = JSON.stringify(config, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = 'amor-e-planejamento-config.json';
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const importData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedConfig = JSON.parse(event.target?.result as string);
        updateConfig(importedConfig);
      } catch (err) {
        console.error('Erro ao importar arquivo:', err);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Deixe o aplicativo com a cara de vocês</p>
        </div>
        <div className="bg-emerald-50 text-emerald-700 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest flex items-center gap-2 border border-emerald-100">
          <CheckCircle2 size={14} /> Projeto Salvo na Nuvem
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Basic Info */}
        <div className="card space-y-4">
          <h3 className="text-lg font-semibold text-stone-700 flex items-center gap-2">
            <Edit2 size={18} className="text-wedding-gold" /> Informações Básicas
          </h3>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Nome da Noiva</label>
              <input 
                className="input-field"
                value={config.brideName}
                onChange={e => updateConfig({ ...config, brideName: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Nome do Noivo</label>
              <input 
                className="input-field"
                value={config.groomName}
                onChange={e => updateConfig({ ...config, groomName: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Data do Casamento</label>
              <input 
                type="date"
                className="input-field"
                value={config.weddingDate}
                onChange={e => updateConfig({ ...config, weddingDate: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Local do Casamento</label>
              <input 
                placeholder="Ex: Balancê"
                className="input-field"
                value={config.weddingLocation || ''}
                onChange={e => updateConfig({ ...config, weddingLocation: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Estilo do Casamento</label>
              <select 
                className="input-field bg-white"
                value={config.weddingStyle}
                onChange={e => updateConfig({ ...config, weddingStyle: e.target.value })}
              >
                <option value="">Selecione um estilo</option>
                {(config.weddingStyles || []).map(style => (
                  <option key={style} value={style}>{style}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Fonte do Nome dos Noivos</label>
              <select 
                className="input-field bg-white"
                value={config.titleFont || 'font-script'}
                onChange={e => updateConfig({ ...config, titleFont: e.target.value })}
              >
                <option value="font-script">Great Vibes (Padrão)</option>
                <option value="font-dancing">Dancing Script (Descontraída)</option>
                <option value="font-alex">Alex Brush (Clássica)</option>
                <option value="font-pinyon">Pinyon Script (Sofisticada)</option>
                <option value="font-playfair">Playfair Display (Elegante Serif)</option>
                <option value="font-cinzel">Cinzel (Imponente)</option>
                <option value="font-montserrat">Montserrat (Moderna)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Photos */}
        <div className="card space-y-4">
          <h3 className="text-lg font-semibold text-stone-700 flex items-center gap-2">
            <Camera size={18} className="text-wedding-gold" /> Fotos do Casal
          </h3>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-2 block">Foto de Capa</label>
              <div className="relative h-32 w-full rounded-xl overflow-hidden border-2 border-dashed border-stone-200 group">
                {config.coverPhoto ? (
                  <>
                    <img src={config.coverPhoto} className="w-full h-full object-cover" alt="Cover Preview" />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                      <label className="flex flex-col items-center gap-1 cursor-pointer text-white hover:text-wedding-gold transition-colors">
                        <Camera size={20} />
                        <span className="text-[10px] font-bold uppercase tracking-tighter">Alterar</span>
                        <input type="file" className="hidden" accept="image/*" onChange={e => handlePhotoUpload(e, 'coverPhoto')} />
                      </label>
                      <button 
                        onClick={() => removePhoto('coverPhoto')}
                        className="flex flex-col items-center gap-1 text-white hover:text-red-400 transition-colors"
                      >
                        <Trash2 size={20} />
                        <span className="text-[10px] font-bold uppercase tracking-tighter">Excluir</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <label className="w-full h-full flex flex-col items-center justify-center text-stone-300 hover:text-wedding-rose hover:bg-stone-50 cursor-pointer transition-all">
                    <Camera size={24} />
                    <span className="text-xs mt-1 font-medium">Adicionar Capa</span>
                    <input type="file" className="hidden" accept="image/*" onChange={e => handlePhotoUpload(e, 'coverPhoto')} />
                  </label>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold uppercase text-stone-400 mb-2 block">Noiva</label>
                <div className="relative aspect-square rounded-full overflow-hidden border-2 border-dashed border-stone-200 group">
                  {config.bridePhoto ? (
                    <>
                      <img src={config.bridePhoto} className="w-full h-full object-cover" alt="Bride Preview" />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                        <label className="flex flex-col items-center gap-0.5 cursor-pointer text-white hover:text-wedding-gold transition-colors">
                          <Camera size={16} />
                          <span className="text-[8px] font-bold uppercase">Alterar</span>
                          <input type="file" className="hidden" accept="image/*" onChange={e => handlePhotoUpload(e, 'bridePhoto')} />
                        </label>
                        <button 
                          onClick={() => removePhoto('bridePhoto')}
                          className="flex flex-col items-center gap-0.5 text-white hover:text-red-400 transition-colors"
                        >
                          <Trash2 size={16} />
                          <span className="text-[8px] font-bold uppercase">Excluir</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <label className="w-full h-full flex flex-col items-center justify-center text-stone-300 hover:text-wedding-rose hover:bg-stone-50 cursor-pointer transition-all">
                      <Camera size={20} />
                      <span className="text-[10px] mt-1 font-medium">Adicionar</span>
                      <input type="file" className="hidden" accept="image/*" onChange={e => handlePhotoUpload(e, 'bridePhoto')} />
                    </label>
                  )}
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase text-stone-400 mb-2 block">Noivo</label>
                <div className="relative aspect-square rounded-full overflow-hidden border-2 border-dashed border-stone-200 group">
                  {config.groomPhoto ? (
                    <>
                      <img src={config.groomPhoto} className="w-full h-full object-cover" alt="Groom Preview" />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                        <label className="flex flex-col items-center gap-0.5 cursor-pointer text-white hover:text-wedding-gold transition-colors">
                          <Camera size={16} />
                          <span className="text-[8px] font-bold uppercase">Alterar</span>
                          <input type="file" className="hidden" accept="image/*" onChange={e => handlePhotoUpload(e, 'groomPhoto')} />
                        </label>
                        <button 
                          onClick={() => removePhoto('groomPhoto')}
                          className="flex flex-col items-center gap-0.5 text-white hover:text-red-400 transition-colors"
                        >
                          <Trash2 size={16} />
                          <span className="text-[8px] font-bold uppercase">Excluir</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <label className="w-full h-full flex flex-col items-center justify-center text-stone-300 hover:text-wedding-rose hover:bg-stone-50 cursor-pointer transition-all">
                      <Camera size={20} />
                      <span className="text-[10px] mt-1 font-medium">Adicionar</span>
                      <input type="file" className="hidden" accept="image/*" onChange={e => handlePhotoUpload(e, 'groomPhoto')} />
                    </label>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* List Customization */}
        <div className="md:col-span-2 space-y-6">
          <div className="flex items-center gap-2 border-b border-stone-200 pb-2">
            <Settings size={20} className="text-wedding-rose" />
            <h3 className="text-xl font-serif text-stone-800">Categorias e Listas</h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <ListManager 
              title="Estilos de Casamento" 
              items={config.weddingStyles || []} 
              onUpdate={(items) => updateList('weddingStyles', items)} 
            />
            <ListManager 
              title="Períodos do Checklist" 
              items={config.checklistPeriods || []} 
              onUpdate={(items) => updateList('checklistPeriods', items)} 
            />
            <ListManager 
              title="Categorias Financeiras" 
              items={config.budgetCategories || []} 
              onUpdate={(items) => updateList('budgetCategories', items)} 
            />
            <ListManager 
              title="Categorias de Fornecedores" 
              items={config.vendorCategories || []} 
              onUpdate={(items) => updateList('vendorCategories', items)} 
            />
            <ListManager 
              title="Categorias de Itens para Casa" 
              items={config.homeCategories || []} 
              onUpdate={(items) => updateList('homeCategories', items)} 
            />
          </div>

          {/* Backup & Export */}
          <div className="card space-y-4 border-t-4 border-t-wedding-gold mt-6">
            <h3 className="text-lg font-semibold text-stone-700 flex items-center gap-2">
              <Upload size={18} className="text-wedding-gold" /> Backup e Exportação
            </h3>
            <p className="text-sm text-stone-500">
              Seu projeto é salvo automaticamente na nuvem. Você também pode exportar suas configurações para um arquivo local como segurança extra.
            </p>
            <div className="flex flex-wrap gap-3">
              <button 
                onClick={exportData}
                className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-xl hover:bg-stone-200 transition-all text-sm font-medium"
              >
                <FileText size={16} /> Exportar Configurações (.json)
              </button>
              <label className="flex items-center gap-2 px-4 py-2 bg-stone-100 text-stone-700 rounded-xl hover:bg-stone-200 transition-all text-sm font-medium cursor-pointer">
                <Upload size={16} /> Importar Configurações
                <input type="file" className="hidden" accept=".json" onChange={importData} />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ListManager({ title, items, onUpdate }: { title: string, items: string[], onUpdate: (items: string[]) => void }) {
  const [newItem, setNewItem] = useState('');

  const addItem = () => {
    if (!newItem.trim()) return;
    if (items.includes(newItem.trim())) return;
    onUpdate([...items, newItem.trim()]);
    setNewItem('');
  };

  const removeItem = (index: number) => {
    const newList = [...items];
    newList.splice(index, 1);
    onUpdate(newList);
  };

  return (
    <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-100 space-y-4">
      <h4 className="text-sm font-bold uppercase tracking-widest text-stone-500">{title}</h4>
      
      <div className="flex gap-2">
        <input 
          type="text" 
          className="input-field py-2" 
          placeholder="Novo item..." 
          value={newItem}
          onChange={e => setNewItem(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addItem()}
        />
        <button onClick={addItem} className="p-2 bg-wedding-rose text-white rounded-xl hover:bg-wedding-rose/90 transition-all">
          <Plus size={20} />
        </button>
      </div>

      <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto no-scrollbar p-1">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2 bg-stone-50 px-3 py-1.5 rounded-full border border-stone-100 text-sm text-stone-600 group">
            <span>{item}</span>
            <button onClick={() => removeItem(idx)} className="text-stone-300 hover:text-red-500 transition-colors">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        {items.length === 0 && <p className="text-xs text-stone-400 italic">Nenhum item cadastrado.</p>}
      </div>
    </div>
  );
}

function BudgetTab({ userId, title, budget, categories }: { userId: string, title: string, budget: BudgetItem[], categories: string[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<Partial<BudgetItem>>({});
  const [newItem, setNewItem] = useState<Partial<BudgetItem>>({
    status: 'pending',
    category: categories[0] || 'Outros',
    paidAmount: 0
  });

  useEffect(() => {
    if (!newItem.category && categories.length > 0) {
      setNewItem(prev => ({ ...prev, category: categories[0] }));
    }
  }, [categories]);

  const addItem = async () => {
    if (!newItem.description || !newItem.amount) return;
    const amount = Number(newItem.amount) || 0;
    const paidAmount = Number(newItem.paidAmount) || 0;
    
    let status: 'paid' | 'pending' | 'partial' = 'pending';
    if (paidAmount >= amount) status = 'paid';
    else if (paidAmount > 0) status = 'partial';

    const item: BudgetItem = {
      id: crypto.randomUUID(),
      description: newItem.description || '',
      amount: amount,
      paidAmount: paidAmount,
      category: newItem.category || 'Outros',
      date: newItem.date || new Date().toISOString().split('T')[0],
      status: status
    };

    try {
      await setDoc(doc(db, `users/${userId}/budget`, item.id), sanitizeForFirestore(item));
      setNewItem({ status: 'pending', category: categories[0] || 'Outros', paidAmount: 0 });
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/budget/${item.id}`);
    }
  };

  const saveEdit = async () => {
    if (!editItem.description || !editItem.amount || !editingId) return;
    const amount = Number(editItem.amount) || 0;
    const paidAmount = Number(editItem.paidAmount) || 0;
    
    let status: 'paid' | 'pending' | 'partial' = 'pending';
    if (paidAmount >= amount) status = 'paid';
    else if (paidAmount > 0) status = 'partial';

    const updatedItem = {
      ...editItem,
      description: editItem.description || '',
      amount: amount,
      paidAmount: paidAmount,
      category: editItem.category || 'Outros',
      date: editItem.date || new Date().toISOString().split('T')[0],
      status: status
    };

    try {
      await updateDoc(doc(db, `users/${userId}/budget`, editingId), sanitizeForFirestore(updatedItem));
      setEditingId(null);
      setEditItem({});
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/budget/${editingId}`);
    }
  };

  const startEditing = (item: BudgetItem) => {
    setEditingId(item.id);
    setEditItem(item);
    setIsAdding(false);
  };

  const removeItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/budget`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/budget/${id}`);
    }
  };

  const toggleStatus = async (item: BudgetItem) => {
    const isPaid = item.status === 'paid';
    const updatedItem = { 
      ...item, 
      status: isPaid ? 'pending' : 'paid',
      paidAmount: isPaid ? 0 : item.amount
    };

    try {
      await updateDoc(doc(db, `users/${userId}/budget`, item.id), sanitizeForFirestore(updatedItem));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/budget/${item.id}`);
    }
  };

  const totalBudget = budget.reduce((acc, f) => acc + f.amount, 0);
  const totalPaid = budget.reduce((acc, f) => acc + f.paidAmount, 0);
  const totalPending = totalBudget - totalPaid;

  // Chart data
  const categoryData = categories.map(cat => ({
    name: cat,
    value: budget.filter(f => f.category === cat).reduce((acc, f) => acc + f.amount, 0)
  })).filter(d => d.value > 0);

  const COLORS = ['#e11d48', '#f43f5e', '#fb7185', '#fda4af', '#fecdd3', '#c5a059', '#d4b475', '#e3c891', '#f2dcad', '#fff0c9'];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Controle de gastos e pagamentos</p>
        </div>
        <button onClick={() => setIsAdding(!isAdding)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar Gasto'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card text-center py-4 bg-stone-50">
          <div className="text-2xl font-serif text-stone-800">R$ {totalBudget.toLocaleString()}</div>
          <div className="text-xs uppercase tracking-widest text-stone-500">Total Previsto</div>
        </div>
        <div className="card text-center py-4 bg-green-50/50">
          <div className="text-2xl font-serif text-green-600">R$ {totalPaid.toLocaleString()}</div>
          <div className="text-xs uppercase tracking-widest text-stone-500">Total Pago</div>
        </div>
        <div className="card text-center py-4 bg-red-50/50">
          <div className="text-2xl font-serif text-red-500">R$ {totalPending.toLocaleString()}</div>
          <div className="text-xs uppercase tracking-widest text-stone-500">Pendente</div>
        </div>
      </div>

      {/* Charts */}
      {categoryData.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="card h-80 flex flex-col">
            <h3 className="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-4">Gastos por Categoria</h3>
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <RePieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value: number) => `R$ ${value.toLocaleString()}`}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                </RePieChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card h-80 flex flex-col">
            <h3 className="text-sm font-semibold text-stone-500 uppercase tracking-wider mb-4">Distribuição de Valores</h3>
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f1f1" />
                  <XAxis dataKey="name" fontSize={10} tick={{ fill: '#888' }} axisLine={false} tickLine={false} />
                  <YAxis fontSize={10} tick={{ fill: '#888' }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${v/1000}k`} />
                  <Tooltip 
                    formatter={(value: number) => `R$ ${value.toLocaleString()}`}
                    cursor={{ fill: '#f9f9f9' }}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="md:col-span-2 lg:col-span-1">
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Descrição</label>
              <input 
                placeholder="Ex: Pagamento Buffet" 
                className="input-field"
                value={newItem.description || ''}
                onChange={e => setNewItem({...newItem, description: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor Total (R$)</label>
              <input 
                type="number"
                placeholder="0,00" 
                className="input-field"
                value={newItem.amount || ''}
                onChange={e => setNewItem({...newItem, amount: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor Já Pago (R$)</label>
              <input 
                type="number"
                placeholder="0,00" 
                className="input-field"
                value={newItem.paidAmount || ''}
                onChange={e => setNewItem({...newItem, paidAmount: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor a Pagar (R$)</label>
              <div className="input-field bg-stone-50 text-stone-500 flex items-center">
                R$ {((Number(newItem.amount) || 0) - (Number(newItem.paidAmount) || 0)).toLocaleString()}
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Categoria</label>
              <select 
                className="input-field bg-white"
                value={newItem.category}
                onChange={e => setNewItem({...newItem, category: e.target.value})}
              >
                {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Data</label>
              <input 
                type="date"
                className="input-field"
                value={newItem.date || ''}
                onChange={e => setNewItem({...newItem, date: e.target.value})}
              />
            </div>
          </div>
          <button onClick={addItem} className="btn-primary w-full">Salvar Gasto</button>
        </motion.div>
      )}

      <div className="space-y-3">
        {budget.length === 0 && !isAdding && (
          <div className="text-center py-12 text-stone-400 italic">Nenhum gasto registrado ainda.</div>
        )}
        {budget.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(f => (
          <div key={f.id}>
            {editingId === f.id ? (
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="card space-y-4 border-wedding-rose/30 bg-wedding-rose/5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="md:col-span-2 lg:col-span-1">
                    <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Descrição</label>
                    <input 
                      className="input-field"
                      value={editItem.description || ''}
                      onChange={e => setEditItem({...editItem, description: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor Total (R$)</label>
                    <input 
                      type="number"
                      className="input-field"
                      value={editItem.amount || ''}
                      onChange={e => setEditItem({...editItem, amount: Number(e.target.value)})}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor Já Pago (R$)</label>
                    <input 
                      type="number"
                      className="input-field"
                      value={editItem.paidAmount || ''}
                      onChange={e => setEditItem({...editItem, paidAmount: Number(e.target.value)})}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Categoria</label>
                    <select 
                      className="input-field bg-white"
                      value={editItem.category}
                      onChange={e => setEditItem({...editItem, category: e.target.value})}
                    >
                      {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Data</label>
                    <input 
                      type="date"
                      className="input-field"
                      value={editItem.date || ''}
                      onChange={e => setEditItem({...editItem, date: e.target.value})}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={saveEdit} className="btn-primary flex-1">Salvar Alterações</button>
                  <button onClick={() => setEditingId(null)} className="px-4 py-2 border border-stone-200 rounded-xl text-stone-500 hover:bg-stone-50 transition-all">Cancelar</button>
                </div>
              </motion.div>
            ) : (
              <div className="card py-4 flex items-center justify-between group">
                <div className="flex items-center gap-4">
                  <button 
                    onClick={() => toggleStatus(f)}
                    className={cn(
                      "w-10 h-10 rounded-full flex items-center justify-center transition-all",
                      f.status === 'paid' ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                    )}
                  >
                    {f.status === 'paid' ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                  </button>
                  <div>
                    <h3 className="font-medium text-stone-800">{f.description}</h3>
                    <div className="flex items-center gap-3 text-xs text-stone-500">
                      <span className="bg-stone-100 px-2 py-0.5 rounded-md">{f.category}</span>
                      <span>{formatDate(f.date)}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="text-right">
                    <div className="font-serif text-lg text-stone-800">R$ {f.amount.toLocaleString()}</div>
                    <div className="flex flex-col items-end">
                      <div className={cn(
                        "text-[10px] uppercase tracking-widest font-bold",
                        f.status === 'paid' ? "text-green-500" : f.status === 'partial' ? "text-wedding-gold" : "text-red-500"
                      )}>
                        {f.status === 'paid' ? 'Pago' : f.status === 'partial' ? 'Parcial' : 'Pendente'}
                      </div>
                      <div className="text-[9px] text-stone-400">
                        Pago: R$ {f.paidAmount.toLocaleString()} | Falta: R$ {(f.amount - f.paidAmount).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => startEditing(f)} className="text-stone-300 hover:text-wedding-gold transition-colors p-1">
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => removeItem(f.id)} className="text-stone-300 hover:text-red-500 transition-colors p-1">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ChecklistTab({ userId, title, checklist, periods }: { userId: string, title: string, checklist: ChecklistItem[], periods: string[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTask, setEditTask] = useState<Partial<ChecklistItem>>({});
  const [newTask, setNewTask] = useState<Partial<ChecklistItem>>({});

  const addTask = async () => {
    if (!newTask.task) return;
    const item: ChecklistItem = {
      id: crypto.randomUUID(),
      task: newTask.task || '',
      month: newTask.month || 'Outros',
      completed: false
    };

    try {
      await setDoc(doc(db, `users/${userId}/checklist`, item.id), sanitizeForFirestore(item));
      setNewTask({});
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/checklist/${item.id}`);
    }
  };

  const saveEdit = async () => {
    if (!editTask.task || !editingId) return;
    const updatedTask = {
      ...editTask,
      task: editTask.task || '',
      month: editTask.month || 'Outros'
    };

    try {
      await updateDoc(doc(db, `users/${userId}/checklist`, editingId), sanitizeForFirestore(updatedTask));
      setEditingId(null);
      setEditTask({});
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/checklist/${editingId}`);
    }
  };

  const startEditing = (task: ChecklistItem) => {
    setEditingId(task.id);
    setEditTask(task);
    setIsAdding(false);
  };

  const toggleTask = async (task: ChecklistItem) => {
    try {
      await updateDoc(doc(db, `users/${userId}/checklist`, task.id), { completed: !task.completed });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/checklist/${task.id}`);
    }
  };

  const removeTask = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/checklist`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/checklist/${id}`);
    }
  };

  const groupedTasks = periods.reduce((acc, month) => {
    const items = checklist.filter(t => t.month === month);
    if (items.length > 0) acc[month] = items;
    return acc;
  }, {} as Record<string, ChecklistItem[]>);

  // Add tasks that don't match standard periods to "Outros"
  const otherTasks = checklist.filter(t => !periods.includes(t.month));
  if (otherTasks.length > 0) {
    groupedTasks["Outros"] = [...(groupedTasks["Outros"] || []), ...otherTasks];
  }

  const completedCount = checklist.filter(t => t.completed).length;
  const progress = checklist.length > 0 ? (completedCount / checklist.length) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">O que fazer mês a mês</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setIsAdding(!isAdding)} className="btn-primary flex items-center gap-2">
            <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar Tarefa'}
          </button>
        </div>
      </div>

      {/* Checklist Progress */}
      <div className="card space-y-3">
        <div className="flex justify-between items-end">
          <div>
            <div className="text-xs uppercase tracking-widest text-stone-500 mb-1">Progresso Geral</div>
            <div className="text-2xl font-serif text-wedding-rose">{completedCount} de {checklist.length} tarefas</div>
          </div>
          <div className="text-lg font-medium text-wedding-gold">{progress.toFixed(0)}%</div>
        </div>
        <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
          <motion.div 
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 1 }}
            className="h-full bg-wedding-rose rounded-full"
          />
        </div>
      </div>

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Tarefa</label>
              <input 
                placeholder="Ex: Contratar fotógrafo" 
                className="input-field"
                value={newTask.task || ''}
                onChange={e => setNewTask({...newTask, task: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Período</label>
              <select 
                className="input-field"
                value={newTask.month || ''}
                onChange={e => setNewTask({...newTask, month: e.target.value})}
              >
                <option value="">Selecione o período</option>
                {periods.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>
          <button onClick={addTask} className="btn-primary w-full">Adicionar Tarefa</button>
        </motion.div>
      )}

      <div className="space-y-8">
        {[...periods, "Outros"].map(month => {
          const tasks = groupedTasks[month] || [];
          
          return (
            <div key={month} className="space-y-3">
              <h3 className="text-lg font-semibold text-stone-400 uppercase tracking-widest pl-2 border-l-2 border-wedding-rose flex justify-between items-center">
                <span>{month}</span>
                {tasks.length === 0 && month !== "Outros" && (
                  <span className="text-[10px] font-normal lowercase tracking-normal text-stone-300 italic">Nenhuma tarefa</span>
                )}
              </h3>
              <div className="grid grid-cols-1 gap-2">
                {tasks.length === 0 && month !== "Outros" ? (
                  <div className="py-4 px-6 border border-dashed border-stone-100 rounded-xl text-stone-300 text-sm italic">
                    Toque em "Adicionar Tarefa" para planejar este período
                  </div>
                ) : (
                  tasks.map(t => (
                    <div key={t.id}>
                      {editingId === t.id ? (
                      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="card space-y-4 border-wedding-rose/30 bg-wedding-rose/5 p-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Tarefa</label>
                            <input 
                              className="input-field"
                              value={editTask.task || ''}
                              onChange={e => setEditTask({...editTask, task: e.target.value})}
                            />
                          </div>
                          <div>
                            <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Período</label>
                            <select 
                              className="input-field"
                              value={editTask.month || ''}
                              onChange={e => setEditTask({...editTask, month: e.target.value})}
                            >
                              {periods.map(m => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                              <option value="Outros">Outros</option>
                            </select>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={saveEdit} className="btn-primary flex-1">Salvar</button>
                          <button onClick={() => setEditingId(null)} className="px-4 py-2 border border-stone-200 rounded-xl text-stone-500 hover:bg-stone-50 transition-all">Cancelar</button>
                        </div>
                      </motion.div>
                    ) : (
                      <div className={cn(
                        "card py-3 px-4 flex items-center justify-between group transition-all",
                        t.completed ? "bg-stone-50 border-stone-100" : ""
                      )}>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => toggleTask(t)}
                            className={cn(
                              "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all",
                              t.completed ? "bg-wedding-rose border-wedding-rose text-white" : "border-stone-200 text-transparent"
                            )}
                          >
                            {t.completed && <CheckCircle2 size={14} />}
                          </button>
                          <span className={cn(
                            "font-medium transition-all",
                            t.completed ? "text-stone-400 line-through" : "text-stone-700"
                          )}>
                            {t.task}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button onClick={() => startEditing(t)} className="text-stone-300 hover:text-wedding-gold transition-colors p-1">
                            <Edit2 size={16} />
                          </button>
                          <button onClick={() => removeTask(t.id)} className="text-stone-300 hover:text-red-500 transition-colors p-1">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  </div>
);
}

function VendorsTab({ userId, title, vendors, categories }: { userId: string, title: string, vendors: Vendor[], categories: string[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editVendor, setEditVendor] = useState<Partial<Vendor>>({});
  const [newVendor, setNewVendor] = useState<Partial<Vendor>>({});
  const [fileLoading, setFileLoading] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileLoading(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      setNewVendor({
        ...newVendor,
        budgetFile: {
          name: file.name,
          data: reader.result as string
        }
      });
      setFileLoading(false);
    };
    reader.readAsDataURL(file);
  };

  const addVendor = async () => {
    if (!newVendor.name) return;
    const vendor: Vendor = {
      id: crypto.randomUUID(),
      name: newVendor.name || '',
      category: newVendor.category || 'Outros',
      contact: newVendor.contact || '',
      notes: newVendor.notes || '',
      price: Number(newVendor.price) || 0,
      servicesOffered: newVendor.servicesOffered || '',
      budgetFile: newVendor.budgetFile
    };
    
    try {
      await setDoc(doc(db, `users/${userId}/vendors`, vendor.id), sanitizeForFirestore(vendor));
      setNewVendor({});
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/vendors/${vendor.id}`);
    }
  };

  const saveEdit = async () => {
    if (!editVendor.name || !editingId) return;
    const updatedVendor = {
      ...editVendor,
      name: editVendor.name || '',
      category: editVendor.category || 'Outros',
      contact: editVendor.contact || '',
      notes: editVendor.notes || '',
      price: Number(editVendor.price) || 0,
      servicesOffered: editVendor.servicesOffered || '',
    };

    try {
      await updateDoc(doc(db, `users/${userId}/vendors`, editingId), sanitizeForFirestore(updatedVendor));
      setEditingId(null);
      setEditVendor({});
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/vendors/${editingId}`);
    }
  };

  const startEditing = (vendor: Vendor) => {
    setEditingId(vendor.id);
    setEditVendor(vendor);
    setIsAdding(false);
  };

  const removeVendor = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/vendors`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/vendors/${id}`);
    }
  };

  const groupedVendors = categories.reduce((acc, cat) => {
    const items = vendors.filter(s => s.category === cat);
    if (items.length > 0) acc[cat] = items;
    return acc;
  }, {} as Record<string, Vendor[]>);

  // Add vendors that don't match standard categories to "Outros"
  const otherVendors = vendors.filter(s => !categories.includes(s.category));
  if (otherVendors.length > 0) {
    groupedVendors["Outros"] = [...(groupedVendors["Outros"] || []), ...otherVendors];
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Organize todos os serviços por categoria</p>
        </div>
        <button onClick={() => setIsAdding(!isAdding)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar'}
        </button>
      </div>

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Nome do Fornecedor</label>
              <input 
                placeholder="Ex: Espaço das Flores" 
                className="input-field"
                value={newVendor.name || ''}
                onChange={e => setNewVendor({...newVendor, name: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Categoria</label>
              <select 
                className="input-field"
                value={newVendor.category || ''}
                onChange={e => setNewVendor({...newVendor, category: e.target.value})}
              >
                <option value="">Selecione uma categoria</option>
                {categories.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Contato</label>
              <input 
                placeholder="WhatsApp ou Email" 
                className="input-field"
                value={newVendor.contact || ''}
                onChange={e => setNewVendor({...newVendor, contact: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor (R$)</label>
              <input 
                type="number"
                placeholder="0,00" 
                className="input-field"
                value={newVendor.price || ''}
                onChange={e => setNewVendor({...newVendor, price: Number(e.target.value)})}
              />
            </div>
          </div>
          
          <div>
            <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">O que oferece / Serviços inclusos</label>
            <textarea 
              placeholder="Descreva o que está incluso no pacote..." 
              className="input-field h-20"
              value={newVendor.servicesOffered || ''}
              onChange={e => setNewVendor({...newVendor, servicesOffered: e.target.value})}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Upload de Orçamento (PDF/Imagem)</label>
              <div className="relative">
                <input 
                  type="file" 
                  className="hidden" 
                  id="budget-upload" 
                  onChange={handleFileUpload}
                  accept="image/*,.pdf"
                />
                <label 
                  htmlFor="budget-upload" 
                  className="flex items-center justify-center gap-2 w-full px-4 py-2 rounded-xl border-2 border-dashed border-stone-200 hover:border-wedding-rose hover:bg-wedding-rose/5 cursor-pointer transition-all text-stone-500"
                >
                  <Upload size={18} />
                  {fileLoading ? 'Carregando...' : newVendor.budgetFile ? newVendor.budgetFile.name : 'Selecionar Arquivo'}
                </label>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Observações</label>
              <input 
                placeholder="Notas internas..." 
                className="input-field"
                value={newVendor.notes || ''}
                onChange={e => setNewVendor({...newVendor, notes: e.target.value})}
              />
            </div>
          </div>

          <button onClick={addVendor} className="btn-primary w-full">Salvar Fornecedor</button>
        </motion.div>
      )}

      <div className="space-y-8">
        {vendors.length === 0 && !isAdding && (
          <div className="text-center py-12 text-stone-400 italic">Nenhum fornecedor cadastrado. Comece a organizar seu casamento!</div>
        )}
        
        {Object.entries(groupedVendors).map(([category, items]) => (
          <div key={category} className="space-y-4">
            <h3 className="text-lg font-semibold text-stone-400 uppercase tracking-widest pl-2 border-l-2 border-wedding-gold">{category}</h3>
            <div className="grid grid-cols-1 gap-4">
              {items.map(s => (
                <div key={s.id}>
                  {editingId === s.id ? (
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="card space-y-4 border-wedding-rose/30 bg-wedding-rose/5">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Nome do Fornecedor</label>
                          <input 
                            className="input-field"
                            value={editVendor.name || ''}
                            onChange={e => setEditVendor({...editVendor, name: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Categoria</label>
                          <select 
                            className="input-field"
                            value={editVendor.category || ''}
                            onChange={e => setEditVendor({...editVendor, category: e.target.value})}
                          >
                            {categories.map(cat => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Contato</label>
                          <input 
                            className="input-field"
                            value={editVendor.contact || ''}
                            onChange={e => setEditVendor({...editVendor, contact: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor (R$)</label>
                          <input 
                            type="number"
                            className="input-field"
                            value={editVendor.price || ''}
                            onChange={e => setEditVendor({...editVendor, price: Number(e.target.value)})}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Serviços Inclusos</label>
                        <textarea 
                          className="input-field h-20"
                          value={editVendor.servicesOffered || ''}
                          onChange={e => setEditVendor({...editVendor, servicesOffered: e.target.value})}
                        />
                      </div>
                      <div className="flex gap-2">
                        <button onClick={saveEdit} className="btn-primary flex-1">Salvar Alterações</button>
                        <button onClick={() => setEditingId(null)} className="px-4 py-2 border border-stone-200 rounded-xl text-stone-500 hover:bg-stone-50 transition-all">Cancelar</button>
                      </div>
                    </motion.div>
                  ) : (
                    <div className="card group relative overflow-hidden">
                      <div className="flex flex-col md:flex-row justify-between gap-4">
                        <div className="flex-1 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xl font-medium text-stone-800">{s.name}</h4>
                            <div className="text-lg font-serif text-wedding-rose">R$ {s.price.toLocaleString()}</div>
                          </div>
                          
                          <div className="flex flex-wrap gap-4 text-sm text-stone-500">
                            <span className="flex items-center gap-1"><Phone size={14} /> {s.contact}</span>
                            {s.budgetFile && (
                              <a 
                                href={s.budgetFile.data} 
                                download={s.budgetFile.name}
                                className="flex items-center gap-1 text-wedding-gold hover:underline"
                              >
                                <FileText size={14} /> Ver Orçamento
                              </a>
                            )}
                          </div>

                          {s.servicesOffered && (
                            <div className="bg-stone-50 p-3 rounded-xl border border-stone-100">
                              <span className="text-[10px] font-bold uppercase text-stone-400 block mb-1">Serviços Inclusos</span>
                              <p className="text-sm text-stone-600 italic">{s.servicesOffered}</p>
                            </div>
                          )}

                          {s.notes && (
                            <p className="text-xs text-stone-400 italic">Obs: {s.notes}</p>
                          )}
                        </div>
                        
                        <div className="flex md:flex-col justify-end gap-2 border-t md:border-t-0 md:border-l border-stone-100 pt-4 md:pt-0 md:pl-4">
                          <button onClick={() => startEditing(s)} className="text-stone-300 hover:text-wedding-gold transition-colors p-2">
                            <Edit2 size={18} />
                          </button>
                          <button onClick={() => removeVendor(s.id)} className="text-stone-300 hover:text-red-500 transition-colors p-2">
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GuestsTab({ userId, title, guests }: { userId: string, title: string, guests: Guest[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editGuest, setEditGuest] = useState<Partial<Guest>>({});
  const [newGuest, setNewGuest] = useState<Partial<Guest>>({
    children: [],
    childrenCount: 0
  });

  const handleChildrenCountChange = (count: number, isEditing = false) => {
    const target = isEditing ? editGuest : newGuest;
    const setter = isEditing ? setEditGuest : setNewGuest;
    
    const currentChildren = target.children || [];
    let newChildren: Child[] = [...currentChildren];
    
    if (count > currentChildren.length) {
      for (let i = currentChildren.length; i < count; i++) {
        newChildren.push({ gender: 'boy', age: 0 });
      }
    } else {
      newChildren = currentChildren.slice(0, count);
    }
    
    setter({ ...target, childrenCount: count, children: newChildren });
  };

  const updateChild = (index: number, field: keyof Child, value: any, isEditing = false) => {
    const target = isEditing ? editGuest : newGuest;
    const setter = isEditing ? setEditGuest : setNewGuest;
    
    const newChildren = [...(target.children || [])];
    newChildren[index] = { ...newChildren[index], [field]: value };
    setter({ ...target, children: newChildren });
  };

  const addGuest = async () => {
    if (!newGuest.name) return;
    const guest: Guest = {
      id: crypto.randomUUID(),
      name: newGuest.name || '',
      contact: newGuest.contact || '',
      confirmed: false,
      plusOnes: 0,
      spouseName: newGuest.spouseName,
      childrenCount: newGuest.childrenCount || 0,
      children: newGuest.children || []
    };

    try {
      await setDoc(doc(db, `users/${userId}/guests`, guest.id), sanitizeForFirestore(guest));
      setNewGuest({
        children: [],
        childrenCount: 0
      });
      setIsAdding(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/guests/${guest.id}`);
    }
  };

  const saveEdit = async () => {
    if (!editGuest.name || !editingId) return;
    const updatedGuest = {
      ...editGuest,
      name: editGuest.name || '',
      contact: editGuest.contact || '',
      spouseName: editGuest.spouseName,
      childrenCount: editGuest.childrenCount || 0,
      children: editGuest.children || []
    };

    try {
      await updateDoc(doc(db, `users/${userId}/guests`, editingId), sanitizeForFirestore(updatedGuest));
      setEditingId(null);
      setEditGuest({});
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/guests/${editingId}`);
    }
  };

  const startEditing = (guest: Guest) => {
    setEditingId(guest.id);
    setEditGuest(guest);
    setIsAdding(false);
  };

  const toggleConfirm = async (guest: Guest) => {
    try {
      await updateDoc(doc(db, `users/${userId}/guests`, guest.id), { confirmed: !guest.confirmed });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/guests/${guest.id}`);
    }
  };

  const removeGuest = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/guests`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/guests/${id}`);
    }
  };

  const totalConfirmed = guests.filter(g => g.confirmed).reduce((acc, g) => acc + 1 + (g.spouseName ? 1 : 0) + (g.childrenCount || 0), 0);
  const totalInvited = guests.reduce((acc, g) => acc + 1 + (g.spouseName ? 1 : 0) + (g.childrenCount || 0), 0);

  const filteredGuests = guests;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Confirmações e lista de presença</p>
        </div>
        <button onClick={() => setIsAdding(!isAdding)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar'}
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4">
        <div className="card text-center py-4">
          <div className="text-3xl font-serif text-emerald-600">{totalConfirmed}</div>
          <div className="text-xs uppercase tracking-widest text-stone-500">Confirmados</div>
        </div>
        <div className="card text-center py-4">
          <div className="text-3xl font-serif text-stone-400">{totalInvited}</div>
          <div className="text-xs uppercase tracking-widest text-stone-500">Total Convidados</div>
        </div>
      </div>

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input 
              placeholder="Nome do Convidado" 
              className="input-field md:col-span-1"
              value={newGuest.name || ''}
              onChange={e => setNewGuest({...newGuest, name: e.target.value})}
            />
            <input 
              placeholder="Contato" 
              className="input-field md:col-span-2"
              value={newGuest.contact || ''}
              onChange={e => setNewGuest({...newGuest, contact: e.target.value})}
            />
          </div>

          {/* Spouse and Children Section */}
          <div className="border-t border-stone-100 pt-4 mt-2 space-y-4">
            <h4 className="text-sm font-semibold text-stone-600 flex items-center gap-2">
              <Users size={16} /> Detalhes da Família
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-500 mb-1">Nome do Cônjuge</label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
                  <input 
                    type="text" 
                    className="w-full pl-9 p-2 border rounded-lg text-sm"
                    value={newGuest.spouseName || ''}
                    onChange={e => setNewGuest({ ...newGuest, spouseName: e.target.value })}
                    placeholder="Nome do parceiro(a)"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-500 mb-1">Quantidade de Filhos</label>
                <div className="relative">
                  <Baby className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
                  <input 
                    type="number" 
                    className="w-full pl-9 p-2 border rounded-lg text-sm"
                    value={newGuest.childrenCount || 0}
                    onChange={e => handleChildrenCountChange(parseInt(e.target.value) || 0)}
                    min="0"
                  />
                </div>
              </div>
            </div>

            {newGuest.children && newGuest.children.length > 0 && (
              <div className="space-y-3 bg-stone-50 p-4 rounded-xl border border-stone-100">
                <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider">Dados dos Filhos</p>
                {newGuest.children.map((child, index) => (
                  <div key={index} className="grid grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-[10px] font-medium text-stone-500 mb-1">Gênero (Filho {index + 1})</label>
                      <select 
                        className="w-full p-2 border rounded-lg text-sm bg-white"
                        value={child.gender}
                        onChange={e => updateChild(index, 'gender', e.target.value)}
                      >
                        <option value="boy">Menino</option>
                        <option value="girl">Menina</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-stone-500 mb-1">Idade</label>
                      <input 
                        type="number" 
                        className="w-full p-2 border rounded-lg text-sm bg-white"
                        value={child.age}
                        onChange={e => updateChild(index, 'age', parseInt(e.target.value) || 0)}
                        min="0"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button onClick={addGuest} className="btn-primary w-full">Adicionar à Lista</button>
        </motion.div>
      )}

      <div className="space-y-2">
        {filteredGuests.length === 0 && !isAdding && (
          <div className="text-center py-12 text-stone-400 italic">
            Nenhum convidado na lista ainda.
          </div>
        )}
        {filteredGuests.map(g => (
          <div key={g.id}>
            {editingId === g.id ? (
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="card space-y-4 border-wedding-rose/30 bg-wedding-rose/5 p-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <input 
                    placeholder="Nome do Convidado" 
                    className="input-field md:col-span-1"
                    value={editGuest.name || ''}
                    onChange={e => setEditGuest({...editGuest, name: e.target.value})}
                  />
                  <input 
                    placeholder="Contato" 
                    className="input-field md:col-span-2"
                    value={editGuest.contact || ''}
                    onChange={e => setEditGuest({...editGuest, contact: e.target.value})}
                  />
                </div>

                <div className="border-t border-stone-100 pt-4 mt-2 space-y-4">
                  <h4 className="text-sm font-semibold text-stone-600 flex items-center gap-2">
                    <Users size={16} /> Detalhes da Família
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-stone-500 mb-1">Nome do Cônjuge</label>
                      <div className="relative">
                        <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
                        <input 
                          type="text" 
                          className="w-full pl-9 p-2 border rounded-lg text-sm"
                          value={editGuest.spouseName || ''}
                          onChange={e => setEditGuest({ ...editGuest, spouseName: e.target.value })}
                          placeholder="Nome do parceiro(a)"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-500 mb-1">Quantidade de Filhos</label>
                      <div className="relative">
                        <Baby className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
                        <input 
                          type="number" 
                          min="0"
                          className="w-full pl-9 p-2 border rounded-lg text-sm"
                          value={editGuest.childrenCount || 0}
                          onChange={e => handleChildrenCountChange(parseInt(e.target.value) || 0, true)}
                        />
                      </div>
                    </div>
                  </div>

                  {editGuest.children && editGuest.children.length > 0 && (
                    <div className="bg-stone-50 p-3 rounded-xl space-y-3 border border-stone-100">
                      <p className="text-[10px] font-bold uppercase text-stone-400">Informações dos Filhos</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {editGuest.children.map((child, idx) => (
                          <div key={idx} className="flex items-center gap-2 bg-white p-2 rounded-lg border border-stone-100">
                            <span className="text-xs font-medium text-stone-400 w-4">#{idx + 1}</span>
                            <select 
                              className="text-xs p-1 border rounded"
                              value={child.gender}
                              onChange={e => updateChild(idx, 'gender', e.target.value, true)}
                            >
                              <option value="boy">Menino</option>
                              <option value="girl">Menina</option>
                            </select>
                            <input 
                              type="number" 
                              placeholder="Idade"
                              className="text-xs p-1 border rounded w-16"
                              value={child.age || ''}
                              onChange={e => updateChild(idx, 'age', parseInt(e.target.value) || 0, true)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <button onClick={saveEdit} className="btn-primary flex-1">Salvar Alterações</button>
                  <button onClick={() => setEditingId(null)} className="px-4 py-2 border border-stone-200 rounded-xl text-stone-500 hover:bg-stone-50 transition-all">Cancelar</button>
                </div>
              </motion.div>
            ) : (
              <div className={cn(
                "card py-4 flex items-center justify-between transition-all",
                g.confirmed ? "bg-green-50 border-green-100" : "bg-red-50 border-red-100"
              )}>
                <div className="flex items-center gap-4">
                  <button onClick={() => toggleConfirm(g)} className={cn(
                    "transition-colors",
                    g.confirmed ? "text-green-600" : "text-red-400"
                  )}>
                    {g.confirmed ? <CheckCircle2 size={24} /> : <Circle size={24} />}
                  </button>
                  <div>
                    <h3 className={cn("font-medium", g.confirmed ? "text-green-800" : "text-red-800")}>
                      {g.name}
                    </h3>
                    <p className={cn("text-xs", g.confirmed ? "text-green-600/70" : "text-red-600/70")}>{g.contact || 'Sem contato'}</p>
                    
                    {(g.spouseName || (g.children && g.children.length > 0)) && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {g.spouseName && (
                          <div className={cn("flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px]", g.confirmed ? "bg-green-100/50 text-green-700" : "bg-red-100/50 text-red-700")}>
                            <UserIcon size={10} /> {g.spouseName}
                          </div>
                        )}
                        {g.children && g.children.map((child, idx) => (
                          <div key={idx} className={cn("flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px]", g.confirmed ? "bg-green-100/50 text-green-700" : "bg-red-100/50 text-red-700")}>
                            <Baby size={10} className={cn(child.gender === 'boy' ? "text-blue-400" : "text-pink-400")} />
                            {child.age} {child.age === 1 ? 'ano' : 'anos'}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => startEditing(g)} className="text-stone-300 hover:text-wedding-gold transition-colors p-1">
                    <Edit2 size={16} />
                  </button>
                  <button onClick={() => removeGuest(g.id)} className={cn("transition-colors p-2", g.confirmed ? "text-green-300 hover:text-red-500" : "text-red-300 hover:text-red-500")}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function HoneymoonTab({ userId, title, honeymoon }: { userId: string, title: string, honeymoon: HoneymoonItem[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newItem, setNewItem] = useState<Partial<HoneymoonItem>>({});

  const popularCities = [
    // Brasil
    "Rio de Janeiro, Brasil", "Gramado, Brasil", "Fernando de Noronha, Brasil", "Maragogi, Brasil",
    "Salvador, Brasil", "Fortaleza, Brasil", "Natal, Brasil", "Florianópolis, Brasil",
    "Curitiba, Brasil", "Belo Horizonte, Brasil", "Brasília, Brasil", "São Paulo, Brasil",
    "Porto de Galinhas, Brasil", "Jericoacoara, Brasil", "Búzios, Brasil", "Angra dos Reis, Brasil",
    "Foz do Iguaçu, Brasil", "Bonito, Brasil", "Paraty, Brasil", "Ouro Preto, Brasil",
    "Maceió, Brasil", "João Pessoa, Brasil", "Aracaju, Brasil", "Vitória, Brasil",
    "Cuiabá, Brasil", "Campo Grande, Brasil", "Goiânia, Brasil", "Manaus, Brasil",
    "Belém, Brasil", "São Luís, Brasil", "Teresina, Brasil", "Palmas, Brasil",
    "Porto Velho, Brasil", "Rio Branco, Brasil", "Macapá, Brasil", "Boa Vista, Brasil",
    
    // Europa - Portugal & Espanha
    "Lisboa, Portugal", "Porto, Portugal", "Funchal, Madeira, Portugal", "Ponta Delgada, Açores, Portugal",
    "Algarve, Portugal", "Cascais, Portugal", "Sintra, Portugal", "Évora, Portugal",
    "Madri, Espanha", "Barcelona, Espanha", "Sevilha, Espanha", "Valência, Espanha",
    "Ibiza, Espanha", "Maiorca, Espanha", "Granada, Espanha", "Bilbao, Espanha",
    
    // Europa - Itália & França
    "Roma, Itália", "Veneza, Itália", "Florença, Itália", "Milão, Itália",
    "Costa Amalfitana, Itália", "Positano, Itália", "Capri, Itália", "Sicília, Itália",
    "Toscana, Itália", "Verona, Itália", "Nápoles, Itália", "Turim, Itália",
    "Paris, França", "Nice, França", "Lyon, França", "Marselha, França",
    "Bordeaux, França", "Estrasburgo, França", "Cannes, França", "Chamonix, França",
    
    // Europa - Outros
    "Londres, Reino Unido", "Edimburgo, Escócia", "Dublin, Irlanda", "Amsterdã, Holanda",
    "Bruxelas, Bélgica", "Zurique, Suíça", "Genebra, Suíça", "Zermatt, Suíça",
    "Lucerna, Suíça", "Viena, Áustria", "Salzburgo, Áustria", "Berlim, Alemanha",
    "Munique, Alemanha", "Hamburgo, Alemanha", "Frankfurt, Alemanha", "Praga, Rep. Tcheca",
    "Budapeste, Hungria", "Varsóvia, Polônia", "Cracóvia, Polônia", "Copenhague, Dinamarca",
    "Estocolmo, Suécia", "Oslo, Noruega", "Helsinque, Finlândia", "Reykjavik, Islândia",
    "Atenas, Grécia", "Santorini, Grécia", "Mykonos, Grécia", "Creta, Grécia",
    "Istambul, Turquia", "Capadócia, Turquia", "Antalya, Turquia", "Dubrovnik, Croácia",
    "Split, Croácia", "Hvar, Croácia", "Moscou, Rússia", "São Petersburgo, Rússia",
    
    // América do Norte
    "Nova York, EUA", "Miami, EUA", "Orlando, EUA", "Las Vegas, EUA",
    "Los Angeles, EUA", "São Francisco, EUA", "Chicago, EUA", "Washington D.C., EUA",
    "Honolulu, Havaí, EUA", "Maui, Havaí, EUA", "Aspen, EUA", "New Orleans, EUA",
    "Toronto, Canadá", "Vancouver, Canadá", "Montreal, Canadá", "Quebec City, Canadá",
    "Cidade do México, México", "Cancun, México", "Playa del Carmen, México", "Tulum, México",
    "Cozumel, México", "Puerto Vallarta, México", "Los Cabos, México",
    
    // América Central e Caribe
    "Punta Cana, Rep. Dominicana", "Santo Domingo, Rep. Dominicana", "Havana, Cuba", "Varadero, Cuba",
    "San Juan, Porto Rico", "Nassau, Bahamas", "Montego Bay, Jamaica", "Negril, Jamaica",
    "Aruba", "Curaçao", "Bonaire", "Saint Barthélemy", "Antígua e Barbuda",
    "Cidade do Panamá, Panamá", "San José, Costa Rica", "Guanacaste, Costa Rica",
    
    // América do Sul
    "Buenos Aires, Argentina", "Bariloche, Argentina", "Mendoza, Argentina", "Ushuaia, Argentina",
    "Santiago, Chile", "Valparaíso, Chile", "Deserto do Atacama, Chile", "Torres del Paine, Chile",
    "Montevidéu, Uruguai", "Punta del Este, Uruguai", "Colônia do Sacramento, Uruguai",
    "Lima, Peru", "Cusco, Peru", "Machu Picchu, Peru", "Bogotá, Colômbia",
    "Cartagena, Colômbia", "Medellín, Colômbia", "Quito, Equador", "Ilhas Galápagos, Equador",
    "La Paz, Bolívia", "Salar de Uyuni, Bolívia", "Assunção, Paraguai", "Caracas, Venezuela",
    
    // Ásia
    "Tóquio, Japão", "Kyoto, Japão", "Osaka, Japão", "Seul, Coreia do Sul",
    "Pequim, China", "Xangai, China", "Hong Kong", "Bangkok, Tailândia",
    "Phuket, Tailândia", "Chiang Mai, Tailândia", "Koh Samui, Tailândia", "Bali, Indonésia",
    "Jacarta, Indonésia", "Singapura", "Kuala Lumpur, Malásia", "Hanoi, Vietnã",
    "Ho Chi Minh, Vietnã", "Siem Reap, Camboja", "Maldivas", "Colombo, Sri Lanka",
    "Nova Deli, Índia", "Mumbai, Índia", "Goa, Índia", "Agra, Índia",
    
    // Oriente Médio e África
    "Dubai, Emirados Árabes", "Abu Dhabi, Emirados Árabes", "Doha, Catar", "Tel Aviv, Israel",
    "Jerusalém, Israel", "Petra, Jordânia", "Marrakech, Marrocos", "Casablanca, Marrocos",
    "Cairo, Egito", "Luxor, Egito", "Cidade do Cabo, África do Sul", "Joanesburgo, África do Sul",
    "Parque Kruger, África do Sul", "Nairóbi, Quênia", "Zanzibar, Tanzânia", "Ilhas Seychelles",
    "Ilhas Maurício", "Antananarivo, Madagascar",
    
    // Oceania
    "Sydney, Austrália", "Melbourne, Austrália", "Brisbane, Austrália", "Perth, Austrália",
    "Auckland, Nova Zelândia", "Queenstown, Nova Zelândia", "Ilhas Fiji", "Bora Bora, Polinésia Francesa",
    "Tahiti, Polinésia Francesa"
  ];

  const calculateDays = (start: string, end: string) => {
    if (!start || !end) return 0;
    const s = new Date(start);
    const e = new Date(end);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;
    const diffTime = e.getTime() - s.getTime();
    if (diffTime < 0) return 0;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  useEffect(() => {
    if (newItem.startDate && newItem.endDate) {
      const days = calculateDays(newItem.startDate, newItem.endDate);
      if (days !== newItem.days) {
        setNewItem(prev => ({ ...prev, days }));
      }
    }
  }, [newItem.startDate, newItem.endDate]);

  const addItem = async () => {
    if (!newItem.destination) return;
    
    const budget = (Number(newItem.hotelCost) || 0) + (Number(newItem.foodCost) || 0) + (Number(newItem.activitiesCost) || 0) + (Number(newItem.carRentalCost) || 0) + (Number(newItem.ticketsCost) || 0);

    if (editingId) {
      const updatedItem = { 
        ...newItem as HoneymoonItem, 
        budget 
      };
      try {
        await updateDoc(doc(db, `users/${userId}/honeymoon`, editingId), sanitizeForFirestore(updatedItem));
        setEditingId(null);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/honeymoon/${editingId}`);
      }
    } else {
      const item: HoneymoonItem = {
        id: crypto.randomUUID(),
        destination: newItem.destination || '',
        startDate: newItem.startDate || '',
        endDate: newItem.endDate || '',
        days: Number(newItem.days) || 0,
        hotelCost: Number(newItem.hotelCost) || 0,
        foodCost: Number(newItem.foodCost) || 0,
        activitiesCost: Number(newItem.activitiesCost) || 0,
        carRentalCost: Number(newItem.carRentalCost) || 0,
        ticketsCost: Number(newItem.ticketsCost) || 0,
        mealPlan: newItem.mealPlan || 'Café da manhã',
        activities: newItem.activities || '',
        budget,
        spent: Number(newItem.spent) || 0
      };
      try {
        await setDoc(doc(db, `users/${userId}/honeymoon`, item.id), sanitizeForFirestore(item));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/honeymoon/${item.id}`);
      }
    }
    setNewItem({});
    setIsAdding(false);
  };

  const startEdit = (item: HoneymoonItem) => {
    setNewItem(item);
    setEditingId(item.id);
    setIsAdding(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/honeymoon`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/honeymoon/${id}`);
    }
  };

  const totalBudget = honeymoon.reduce((acc, h) => acc + h.budget, 0);
  const totalSpent = honeymoon.reduce((acc, h) => acc + h.spent, 0);
  const progressPercentage = totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Planejando a primeira viagem como casados</p>
        </div>
        <button onClick={() => { setIsAdding(!isAdding); if (isAdding) { setEditingId(null); setNewItem({}); } }} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar Destino'}
        </button>
      </div>

      {/* Budget Progress Bar */}
      {totalBudget > 0 && (
        <div className="card space-y-3">
          <div className="flex justify-between items-end">
            <div>
              <div className="text-xs uppercase tracking-widest text-stone-500 mb-1">Orçamento Total</div>
              <div className="text-2xl font-serif text-wedding-rose">R$ {totalSpent.toLocaleString()} / R$ {totalBudget.toLocaleString()}</div>
            </div>
            <div className="text-right">
              <div className="text-xs uppercase tracking-widest text-stone-500 mb-1">Progresso</div>
              <div className="text-lg font-medium text-wedding-gold">{progressPercentage.toFixed(1)}%</div>
            </div>
          </div>
          <div className="w-full h-3 bg-stone-100 rounded-full overflow-hidden">
            <motion.div 
              initial={{ width: 0 }}
              animate={{ width: `${progressPercentage}%` }}
              transition={{ duration: 1, ease: "easeOut" }}
              className={cn(
                "h-full rounded-full transition-all",
                progressPercentage > 90 ? "bg-red-400" : "bg-wedding-rose"
              )}
            />
          </div>
          {totalSpent > totalBudget && (
            <p className="text-xs text-red-500 italic">Atenção: O gasto total excedeu o orçamento planejado!</p>
          )}
        </div>
      )}

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-3">
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Destino</label>
              <input 
                list="cities"
                placeholder="Para onde vocês vão?" 
                className="input-field"
                value={newItem.destination || ''}
                onChange={e => setNewItem({...newItem, destination: e.target.value})}
              />
              <datalist id="cities">
                {popularCities.map(city => <option key={city} value={city} />)}
              </datalist>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Ida</label>
              <input 
                type="date"
                className="input-field"
                value={newItem.startDate || ''}
                onChange={e => setNewItem({...newItem, startDate: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Volta</label>
              <input 
                type="date"
                className="input-field"
                value={newItem.endDate || ''}
                onChange={e => setNewItem({...newItem, endDate: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Duração (Dias)</label>
              <input 
                type="number"
                placeholder="Calculado automaticamente" 
                className="input-field bg-stone-50"
                value={newItem.days || ''}
                readOnly
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Passagens (R$)</label>
              <input 
                type="number"
                placeholder="R$ 0,00" 
                className="input-field"
                value={newItem.ticketsCost || ''}
                onChange={e => setNewItem({...newItem, ticketsCost: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Hotel (R$)</label>
              <input 
                type="number"
                placeholder="R$ 0,00" 
                className="input-field"
                value={newItem.hotelCost || ''}
                onChange={e => setNewItem({...newItem, hotelCost: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Alimentação (R$)</label>
              <input 
                type="number"
                placeholder="R$ 0,00" 
                className="input-field"
                value={newItem.foodCost || ''}
                onChange={e => setNewItem({...newItem, foodCost: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Passeios (R$)</label>
              <input 
                type="number"
                placeholder="R$ 0,00" 
                className="input-field"
                value={newItem.activitiesCost || ''}
                onChange={e => setNewItem({...newItem, activitiesCost: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Aluguel Carro (R$)</label>
              <input 
                type="number"
                placeholder="R$ 0,00" 
                className="input-field"
                value={newItem.carRentalCost || ''}
                onChange={e => setNewItem({...newItem, carRentalCost: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Regime de Alimentação</label>
              <select 
                className="input-field bg-white"
                value={newItem.mealPlan || 'Café da manhã'}
                onChange={e => setNewItem({...newItem, mealPlan: e.target.value})}
              >
                <option value="Café da manhã">Café da manhã</option>
                <option value="Meia pensão">Meia pensão</option>
                <option value="All inclusive">All inclusive</option>
                <option value="Café e janta">Café e janta</option>
                <option value="Outro">Outro</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Já Gasto (R$)</label>
              <input 
                type="number"
                placeholder="Quanto já pagou?" 
                className="input-field"
                value={newItem.spent || ''}
                onChange={e => setNewItem({...newItem, spent: Number(e.target.value)})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Atividades Planejadas</label>
              <input 
                placeholder="Ex: Jantar romântico, Mergulho..." 
                className="input-field"
                value={newItem.activities || ''}
                onChange={e => setNewItem({...newItem, activities: e.target.value})}
              />
            </div>
          </div>
          <button onClick={addItem} className="btn-primary w-full">
            {editingId ? 'Salvar Alterações' : 'Salvar Planejamento de Viagem'}
          </button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-6">
        {honeymoon.length === 0 && !isAdding && (
          <div className="text-center py-12 text-stone-400 italic">Para onde vocês vão? Adicione um destino!</div>
        )}
        {honeymoon.map(h => (
          <div key={h.id} className="card relative overflow-hidden group border-l-4 border-l-wedding-rose">
            <div className="absolute top-0 right-0 p-4 flex items-center gap-2">
              <button onClick={() => startEdit(h)} className="text-stone-300 hover:text-wedding-gold transition-colors">
                <Edit2 size={18} />
              </button>
              <button onClick={() => removeItem(h.id)} className="text-stone-300 hover:text-red-500 transition-colors">
                <Trash2 size={18} />
              </button>
            </div>
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <div className="flex items-center gap-2 text-wedding-gold mb-1">
                    <MapPin size={16} />
                    <span className="text-xs font-bold uppercase tracking-widest">Destino Lua de Mel</span>
                  </div>
                  <h3 className="text-3xl font-serif text-wedding-rose">{h.destination}</h3>
                  <div className="flex items-center gap-4 text-sm text-stone-500 mt-1">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} /> 
                      {h.startDate ? formatDate(h.startDate) : 'A definir'} - {h.endDate ? formatDate(h.endDate) : 'A definir'}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-stone-700">{h.days} dias</span>
                  </div>
                </div>
                <div className="text-left md:text-right">
                  <div className="text-xs uppercase tracking-widest text-stone-400 mb-1">Total Planejado</div>
                  <div className="text-2xl font-serif text-stone-800">R$ {h.budget.toLocaleString()}</div>
                  <div className="text-xs text-wedding-rose font-medium">R$ {h.spent.toLocaleString()} já pagos</div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <CostItem icon={<Truck className="rotate-12" size={16} />} label="Passagens" value={h.ticketsCost} />
                <CostItem icon={<Heart size={16} />} label="Hotel" value={h.hotelCost} subLabel={h.mealPlan} />
                <CostItem icon={<Users size={16} />} label="Alimentação" value={h.foodCost} />
                <CostItem icon={<Palmtree size={16} />} label="Passeios" value={h.activitiesCost} />
                <CostItem icon={<Truck size={16} />} label="Carro" value={h.carRentalCost} />
              </div>

              {h.activities && (
                <div className="bg-wedding-cream/50 p-4 rounded-2xl border border-wedding-rose/10">
                  <h4 className="text-xs font-bold uppercase text-wedding-rose mb-2">Atividades Planejadas</h4>
                  <p className="text-sm text-stone-600 italic">"{h.activities}"</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CostItem({ icon, label, value, subLabel }: { icon: React.ReactNode, label: string, value: number, subLabel?: string }) {
  return (
    <div className="bg-stone-50 p-3 rounded-xl border border-stone-100">
      <div className="flex items-center gap-2 text-stone-400 mb-1">
        {icon}
        <span className="text-[10px] font-bold uppercase tracking-tight">{label}</span>
      </div>
      <div className="text-sm font-semibold text-stone-800">R$ {value.toLocaleString()}</div>
      {subLabel && <div className="text-[10px] text-wedding-rose font-medium">{subLabel}</div>}
    </div>
  );
}

function DecorationTab({ userId, title, decoration }: { userId: string, title: string, decoration: DecorationItem[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newItem, setNewItem] = useState<Partial<DecorationItem>>({});

  const addItem = async () => {
    if (!newItem.item) return;
    
    if (editingId) {
      const updatedItem = { ...newItem as DecorationItem };
      try {
        await updateDoc(doc(db, `users/${userId}/decoration`, editingId), sanitizeForFirestore(updatedItem));
        setEditingId(null);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/decoration/${editingId}`);
      }
    } else {
      const item: DecorationItem = {
        id: crypto.randomUUID(),
        item: newItem.item || '',
        area: newItem.area || 'Geral',
        status: 'pending',
        supplier: newItem.supplier || '',
        price: Number(newItem.price) || 0,
        location: newItem.location || ''
      };
      try {
        await setDoc(doc(db, `users/${userId}/decoration`, item.id), sanitizeForFirestore(item));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/decoration/${item.id}`);
      }
    }
    setNewItem({});
    setIsAdding(false);
  };

  const startEdit = (item: DecorationItem) => {
    setNewItem(item);
    setEditingId(item.id);
    setIsAdding(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleStatus = async (item: DecorationItem) => {
    const nextStatus: DecorationItem['status'] = item.status === 'pending' ? 'in-progress' : item.status === 'in-progress' ? 'completed' : 'pending';
    try {
      await updateDoc(doc(db, `users/${userId}/decoration`, item.id), { status: nextStatus });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/decoration/${item.id}`);
    }
  };

  const removeItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/decoration`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/decoration/${id}`);
    }
  };

  const areas = Array.from(new Set(decoration.map(d => d.area)));

  const totalBudget = decoration.reduce((acc, d) => acc + (d.price || 0), 0);
  const totalCompleted = decoration.filter(d => d.status === 'completed').reduce((acc, d) => acc + (d.price || 0), 0);
  const completedCount = decoration.filter(d => d.status === 'completed').length;
  const totalCount = decoration.length;
  const progressPercentage = totalBudget > 0 ? (totalCompleted / totalBudget) * 100 : 0;
  const checklistPercentage = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Checklist de decoração e estilo</p>
        </div>
        <button onClick={() => { setIsAdding(!isAdding); if (isAdding) { setEditingId(null); setNewItem({}); } }} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar Item'}
        </button>
      </div>

      {/* Decoration Summary Panels */}
      {totalCount > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="card space-y-3">
            <div className="flex justify-between items-end">
              <div>
                <div className="text-xs uppercase tracking-widest text-stone-500 mb-1">Gastos Ornamentação</div>
                <div className="text-2xl font-serif text-wedding-rose">R$ {totalCompleted.toLocaleString()} / R$ {totalBudget.toLocaleString()}</div>
              </div>
              <div className="text-right">
                <div className="text-xs uppercase tracking-widest text-stone-500 mb-1">Financeiro</div>
                <div className="text-lg font-medium text-wedding-gold">{progressPercentage.toFixed(1)}%</div>
              </div>
            </div>
            <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${progressPercentage}%` }}
                className="h-full bg-wedding-rose rounded-full"
              />
            </div>
          </div>

          <div className="card space-y-3">
            <div className="flex justify-between items-end">
              <div>
                <div className="text-xs uppercase tracking-widest text-stone-500 mb-1">Checklist Itens</div>
                <div className="text-2xl font-serif text-stone-800">{completedCount} / {totalCount} concluídos</div>
              </div>
              <div className="text-right">
                <div className="text-xs uppercase tracking-widest text-stone-500 mb-1">Progresso</div>
                <div className="text-lg font-medium text-wedding-gold">{checklistPercentage.toFixed(1)}%</div>
              </div>
            </div>
            <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${checklistPercentage}%` }}
                className="h-full bg-wedding-gold rounded-full"
              />
            </div>
          </div>
        </div>
      )}

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Item</label>
              <input 
                placeholder="Ex: Flores do Altar" 
                className="input-field"
                value={newItem.item || ''}
                onChange={e => setNewItem({...newItem, item: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Área</label>
              <input 
                placeholder="Ex: Cerimônia, Recepção" 
                className="input-field"
                value={newItem.area || ''}
                onChange={e => setNewItem({...newItem, area: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Fornecedor</label>
              <input 
                placeholder="Nome do Fornecedor" 
                className="input-field"
                value={newItem.supplier || ''}
                onChange={e => setNewItem({...newItem, supplier: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Valor (R$)</label>
              <input 
                type="number"
                placeholder="0,00" 
                className="input-field"
                value={newItem.price || ''}
                onChange={e => setNewItem({...newItem, price: Number(e.target.value)})}
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Onde encontrar / Link</label>
              <input 
                placeholder="Link ou Localização" 
                className="input-field"
                value={newItem.location || ''}
                onChange={e => setNewItem({...newItem, location: e.target.value})}
              />
            </div>
          </div>
          <button onClick={addItem} className="btn-primary w-full">
            {editingId ? 'Salvar Alterações' : 'Adicionar Item'}
          </button>
        </motion.div>
      )}

      <div className="space-y-8">
        {decoration.length === 0 && !isAdding && (
          <div className="text-center py-12 text-stone-400 italic">Como será a decoração? Comece a listar os itens!</div>
        )}
        
        {areas.length > 0 ? areas.map(area => (
          <div key={area} className="space-y-3">
            <h3 className="text-lg font-semibold text-stone-400 uppercase tracking-widest pl-2">{area}</h3>
            <div className="grid grid-cols-1 gap-2">
              {decoration.filter(d => d.area === area).map(d => (
                <div key={d.id} className="card py-3 px-4 flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => toggleStatus(d)}
                      className={cn(
                        "w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all",
                        d.status === 'completed' ? "bg-wedding-rose border-wedding-rose text-white" : 
                        d.status === 'in-progress' ? "border-wedding-gold text-wedding-gold" : "border-stone-200 text-transparent"
                      )}
                    >
                      {d.status === 'completed' ? <CheckCircle2 size={14} /> : d.status === 'in-progress' ? <div className="w-2 h-2 bg-wedding-gold rounded-full" /> : null}
                    </button>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "font-medium transition-all",
                          d.status === 'completed' ? "text-stone-400 line-through" : "text-stone-700"
                        )}>
                          {d.item}
                        </span>
                      </div>
                      {(d.supplier || d.price || d.location) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-[10px] text-stone-500">
                          {d.supplier && <span className="flex items-center gap-1"><Users size={10} /> {d.supplier}</span>}
                          {d.price && d.price > 0 && <span className="flex items-center gap-1 font-medium text-wedding-rose"><DollarSign size={10} /> R$ {d.price.toLocaleString()}</span>}
                          {d.location && <span className="flex items-center gap-1"><MapPin size={10} /> {d.location}</span>}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => startEdit(d)} className="text-stone-300 hover:text-wedding-gold transition-colors p-1">
                      <Edit2 size={16} />
                    </button>
                    <button onClick={() => removeItem(d.id)} className="text-stone-300 hover:text-red-500 transition-colors p-1">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )) : null}
      </div>
    </div>
  );
}

function Countdown({ targetDate }: { targetDate: string }) {
  const [timeLeft, setTimeLeft] = useState<{ days: number, hours: number, minutes: number, seconds: number } | null>(null);

  useEffect(() => {
    const calculateTimeLeft = () => {
      if (!targetDate) return null;
      const [year, month, day] = targetDate.split('-').map(Number);
      const target = new Date(year, month - 1, day);
      const difference = +target - +new Date();
      let timeLeft = null;

      if (difference > 0) {
        timeLeft = {
          days: Math.floor(difference / (1000 * 60 * 60 * 24)),
          hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
          minutes: Math.floor((difference / 1000 / 60) % 60),
          seconds: Math.floor((difference / 1000) % 60),
        };
      }
      return timeLeft;
    };

    setTimeLeft(calculateTimeLeft());
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft());
    }, 1000);

    return () => clearInterval(timer);
  }, [targetDate]);

  if (!timeLeft) return <div className="text-black/60 italic">O grande dia chegou!</div>;

  return (
    <div className="flex gap-4 text-black justify-center">
      <div className="flex flex-col items-center">
        <span className="text-2xl md:text-3xl font-serif">{timeLeft.days}</span>
        <span className="text-[10px] uppercase tracking-widest opacity-60">Dias</span>
      </div>
      <div className="flex flex-col items-center">
        <span className="text-2xl md:text-3xl font-serif">{timeLeft.hours}</span>
        <span className="text-[10px] uppercase tracking-widest opacity-60">Horas</span>
      </div>
      <div className="flex flex-col items-center">
        <span className="text-2xl md:text-3xl font-serif">{timeLeft.minutes}</span>
        <span className="text-[10px] uppercase tracking-widest opacity-60">Min</span>
      </div>
      <div className="flex flex-col items-center">
        <span className="text-2xl md:text-3xl font-serif">{timeLeft.seconds}</span>
        <span className="text-[10px] uppercase tracking-widest opacity-60">Seg</span>
      </div>
    </div>
  );
}

function CoverTab({ config }: { config: WeddingConfig }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-12 py-12">
      <motion.div 
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1 }}
        className="relative"
      >
        {/* Decorative elements */}
        <div className="absolute -top-10 -left-10 w-32 h-32 bg-wedding-rose/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-10 -right-10 w-32 h-32 bg-wedding-gold/10 rounded-full blur-3xl animate-pulse" />
        
        <div className="relative z-10 flex flex-col md:flex-row items-center gap-8 md:gap-16">
          <div className="relative">
            <div className="w-48 h-48 md:w-64 md:h-64 rounded-full overflow-hidden border-4 border-white shadow-2xl ring-8 ring-wedding-rose/5">
              {config.bridePhoto ? (
                <img src={config.bridePhoto} className="w-full h-full object-cover" alt={config.brideName} />
              ) : (
                <div className="w-full h-full bg-stone-100 flex items-center justify-center text-stone-300">
                  <UserIcon size={64} />
                </div>
              )}
            </div>
            <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 bg-white px-6 py-2 rounded-full shadow-lg border border-stone-100">
              <span className={cn("text-2xl text-black whitespace-nowrap", config.titleFont || "font-script")}>
                {config.brideName}
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center justify-center">
            <Heart className="text-black animate-bounce" size={48} fill="currentColor" />
          </div>

          <div className="relative">
            <div className="w-48 h-48 md:w-64 md:h-64 rounded-full overflow-hidden border-4 border-white shadow-2xl ring-8 ring-wedding-rose/5">
              {config.groomPhoto ? (
                <img src={config.groomPhoto} className="w-full h-full object-cover" alt={config.groomName} />
              ) : (
                <div className="w-full h-full bg-stone-100 flex items-center justify-center text-stone-300">
                  <UserIcon size={64} />
                </div>
              )}
            </div>
            <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 bg-white px-6 py-2 rounded-full shadow-lg border border-stone-100">
              <span className={cn("text-2xl text-black whitespace-nowrap", config.titleFont || "font-script")}>
                {config.groomName}
              </span>
            </div>
          </div>
        </div>
      </motion.div>

      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.8 }}
        className="space-y-4"
      >
        <h2 className={cn("text-5xl md:text-7xl text-black", config.titleFont || "font-script")}>
          {config.brideName} & {config.groomName}
        </h2>
        <div className="flex items-center justify-center gap-4 text-black serif italic text-xl md:text-2xl">
          <div className="h-px w-8 bg-stone-200" />
          <span>{formatDate(config.weddingDate)}</span>
          <div className="h-px w-8 bg-stone-200" />
        </div>
        {config.weddingStyle && (
          <p className="text-black font-medium tracking-widest uppercase text-sm">
            Estilo {config.weddingStyle}
          </p>
        )}
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2 }}
        className="pt-8"
      >
        <div className="bg-white/50 backdrop-blur-sm p-8 rounded-3xl border border-white shadow-sm inline-block">
          <Countdown targetDate={config.weddingDate} />
        </div>
      </motion.div>
    </div>
  );
}

function WeddingTab({ title, config, invitations, guests }: { title: string, config: WeddingConfig, invitations: Invitation[], guests: Guest[] }) {
  const totalInvitations = invitations.length;
  const deliveredInvitations = invitations.filter(i => i.status === 'delivered').length;
  const pendingInvitations = totalInvitations - deliveredInvitations;

  const totalAdults = guests.reduce((acc, g) => acc + 1 + (g.spouseName ? 1 : 0), 0);
  const totalChildren = guests.reduce((acc, g) => acc + (g.childrenCount || 0), 0);
  const totalGuests = totalAdults + totalChildren;

  const confirmedAdults = guests.filter(g => g.confirmed).reduce((acc, g) => acc + 1 + (g.spouseName ? 1 : 0), 0);
  const confirmedChildren = guests.filter(g => g.confirmed).reduce((acc, g) => acc + (g.childrenCount || 0), 0);
  const confirmedGuests = confirmedAdults + confirmedChildren;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Visão geral do grande dia</p>
        </div>
        <div className={cn("flex items-center gap-2 text-wedding-rose text-4xl", config.titleFont || "font-script")}>
          <span>{config.brideName}</span>
          <Heart size={24} fill="currentColor" />
          <span>{config.groomName}</span>
        </div>
      </div>

      {/* Guests Panel */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-stone-700 flex items-center gap-2">
          <Users size={18} className="text-wedding-rose" /> Painel de Convidados
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 className="text-emerald-500" size={24} />
            </div>
            <p className="text-sm text-stone-500 uppercase tracking-widest mb-1">Confirmados</p>
            <p className="text-4xl font-serif text-emerald-600">{confirmedGuests}</p>
            <div className="mt-2 text-[10px] uppercase tracking-wider text-emerald-600/60 flex gap-3">
              <span>{confirmedAdults} Adultos</span>
              <span>{confirmedChildren} Crianças</span>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-stone-50 rounded-full flex items-center justify-center mb-4">
              <Users className="text-stone-400" size={24} />
            </div>
            <p className="text-sm text-stone-500 uppercase tracking-widest mb-1">Total Convidados</p>
            <p className="text-4xl font-serif text-stone-800">{totalGuests}</p>
            <div className="mt-2 text-[10px] uppercase tracking-wider text-stone-400 flex gap-3">
              <span>{totalAdults} Adultos</span>
              <span>{totalChildren} Crianças</span>
            </div>
          </div>
        </div>
      </div>

      {/* Invitations Panel */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-stone-700 flex items-center gap-2">
          <Mail size={18} className="text-wedding-rose" /> Painel de Convites
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-stone-50 rounded-full flex items-center justify-center mb-4">
              <Mail className="text-stone-400" size={24} />
            </div>
            <p className="text-sm text-stone-500 uppercase tracking-widest mb-1">Total de Convites</p>
            <p className="text-4xl font-serif text-stone-800">{totalInvitations}</p>
          </div>

          <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-yellow-50 rounded-full flex items-center justify-center mb-4">
              <Truck className="text-yellow-500" size={24} />
            </div>
            <p className="text-sm text-stone-500 uppercase tracking-widest mb-1">A Entregar</p>
            <p className="text-4xl font-serif text-yellow-600">{pendingInvitations}</p>
          </div>

          <div className="bg-white p-6 rounded-3xl shadow-sm border border-stone-100 flex flex-col items-center text-center">
            <div className="w-12 h-12 bg-green-50 rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 className="text-green-500" size={24} />
            </div>
            <p className="text-sm text-stone-500 uppercase tracking-widest mb-1">Entregues</p>
            <p className="text-4xl font-serif text-green-600">{deliveredInvitations}</p>
          </div>
        </div>
      </div>

      <div className="bg-wedding-rose/5 p-8 rounded-3xl border border-wedding-rose/10">
        <div className="flex flex-col md:flex-row items-center gap-8">
          <div className="flex-1 text-center md:text-left">
            <h3 className="text-2xl font-serif text-wedding-rose mb-2">Contagem Regressiva</h3>
            <p className="text-stone-600 italic serif">Cada segundo nos aproxima do nosso "sim".</p>
          </div>
          <div className="bg-wedding-rose p-6 rounded-2xl shadow-lg">
            <Countdown targetDate={config.weddingDate} />
          </div>
        </div>
      </div>
    </div>
  );
}

function MusicTab({ userId, title, music }: { userId: string, title: string, music: MusicItem[] }) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newItem, setNewItem] = useState<Partial<MusicItem>>({});

  const addItem = async () => {
    if (!newItem.moment) return;
    
    if (editingId) {
      const updatedItem = { ...newItem as MusicItem };
      try {
        await updateDoc(doc(db, `users/${userId}/music`, editingId), sanitizeForFirestore(updatedItem));
        setEditingId(null);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/music/${editingId}`);
      }
    } else {
      const item: MusicItem = {
        id: crypto.randomUUID(),
        moment: newItem.moment || '',
        songTitle: newItem.songTitle || '',
        artist: newItem.artist || '',
        link: newItem.link || ''
      };
      try {
        await setDoc(doc(db, `users/${userId}/music`, item.id), sanitizeForFirestore(item));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/music/${item.id}`);
      }
    }
    setNewItem({});
    setIsAdding(false);
  };

  const startEdit = (item: MusicItem) => {
    setNewItem(item);
    setEditingId(item.id);
    setIsAdding(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, `users/${userId}/music`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${userId}/music/${id}`);
    }
  };

  const totalSongs = music.length;
  const definedSongs = music.filter(m => m.songTitle).length;
  const pendingSongs = totalSongs - definedSongs;

  const addDefaultMoments = async () => {
    const defaults = [
      { id: '1', moment: 'Entrada do Noivo', songTitle: '', artist: '' },
      { id: '2', moment: 'Entrada dos Padrinhos', songTitle: '', artist: '' },
      { id: '3', moment: 'Entrada da Noiva', songTitle: '', artist: '' },
      { id: '4', moment: 'Entrada das Alianças', songTitle: '', artist: '' },
      { id: '5', moment: 'Saída dos Noivos', songTitle: '', artist: '' },
      { id: '6', moment: 'Saída dos Padrinhos', songTitle: '', artist: '' },
      { id: '7', moment: 'Saída dos Pais', songTitle: '', artist: '' }
    ];

    // Only add moments that don't already exist (by name)
    const newMoments = defaults.filter(def => !music.some(m => m.moment === def.moment));
    if (newMoments.length > 0) {
      try {
        const batch = writeBatch(db);
        newMoments.forEach(m => {
          const id = crypto.randomUUID();
          const docRef = doc(db, `users/${userId}/music`, id);
          batch.set(docRef, { ...m, id });
        });
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/music`);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
        <div>
          <h2 className="text-3xl text-stone-800">{title}</h2>
          <p className="text-stone-500 serif italic">Trilha sonora do grande dia</p>
        </div>
        <div className="flex gap-2 w-full md:w-auto">
          {music.length < 7 && (
            <button onClick={addDefaultMoments} className="flex-1 md:flex-none px-4 py-2 border border-stone-200 rounded-xl text-stone-600 hover:bg-stone-50 transition-all text-sm flex items-center justify-center gap-2">
              <Sparkles size={16} className="text-wedding-rose" /> Adicionar Exemplos
            </button>
          )}
          <button onClick={() => { setIsAdding(!isAdding); if (isAdding) { setEditingId(null); setNewItem({}); } }} className="flex-1 md:flex-none btn-primary flex items-center justify-center gap-2">
            <Plus size={18} /> {isAdding ? 'Cancelar' : 'Adicionar Música'}
          </button>
        </div>
      </div>

      {/* Music Summary Panel */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card flex flex-col items-center text-center py-4 border-l-4 border-l-stone-400">
          <div className="text-2xl font-serif text-stone-800">{totalSongs}</div>
          <div className="text-[10px] uppercase tracking-widest text-stone-500 font-bold">Total de Momentos</div>
        </div>
        <div className="card flex flex-col items-center text-center py-4 border-l-4 border-l-green-500">
          <div className="text-2xl font-serif text-green-600">{definedSongs}</div>
          <div className="text-[10px] uppercase tracking-widest text-stone-500 font-bold">Músicas Definidas</div>
        </div>
        <div className="card flex flex-col items-center text-center py-4 border-l-4 border-l-red-500">
          <div className="text-2xl font-serif text-red-600">{pendingSongs}</div>
          <div className="text-[10px] uppercase tracking-widest text-stone-500 font-bold">Pendentes</div>
        </div>
      </div>

      {isAdding && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Momento / Entrada</label>
              <input 
                placeholder="Ex: Entrada da Noiva" 
                className="input-field"
                value={newItem.moment || ''}
                onChange={e => setNewItem({...newItem, moment: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Título da Música</label>
              <input 
                placeholder="Nome da música" 
                className="input-field"
                value={newItem.songTitle || ''}
                onChange={e => setNewItem({...newItem, songTitle: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Artista / Cantor</label>
              <input 
                placeholder="Nome do artista" 
                className="input-field"
                value={newItem.artist || ''}
                onChange={e => setNewItem({...newItem, artist: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase text-stone-400 mb-1 block">Link (Spotify/YouTube)</label>
              <input 
                placeholder="https://..." 
                className="input-field"
                value={newItem.link || ''}
                onChange={e => setNewItem({...newItem, link: e.target.value})}
              />
            </div>
          </div>
          <button onClick={addItem} className="btn-primary w-full">
            {editingId ? 'Salvar Alterações' : 'Adicionar à Playlist'}
          </button>
        </motion.div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {music.length === 0 && !isAdding && (
          <div className="card py-16 flex flex-col items-center justify-center text-center space-y-4 border-dashed border-2 border-stone-200 bg-stone-50/50">
            <div className="w-16 h-16 bg-wedding-rose/10 rounded-full flex items-center justify-center text-wedding-rose">
              <Music size={32} />
            </div>
            <div>
              <h3 className="text-xl font-serif text-stone-800">Sua trilha sonora começa aqui</h3>
              <p className="text-stone-500 text-sm max-w-xs mx-auto">Adicione as músicas que marcarão cada momento especial da sua cerimônia e festa.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={addDefaultMoments} className="btn-secondary flex items-center gap-2">
                <Sparkles size={18} className="text-wedding-rose" /> Usar Sugestões
              </button>
              <button onClick={() => setIsAdding(true)} className="btn-primary flex items-center gap-2">
                <Plus size={18} /> Criar Novo
              </button>
            </div>
          </div>
        )}
        {music.map(m => (
          <div 
            key={m.id} 
            className={cn(
              "card py-4 px-6 flex items-center justify-between group border-l-4 hover:shadow-md transition-all",
              m.songTitle ? "border-l-green-500 bg-green-50/30" : "border-l-red-500 bg-red-50/30"
            )}
          >
            <div className="flex items-center gap-4">
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center",
                m.songTitle ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
              )}>
                <Music size={20} />
              </div>
              <div>
                <div className={cn(
                  "text-[10px] font-bold uppercase tracking-widest mb-0.5",
                  m.songTitle ? "text-green-600" : "text-red-600"
                )}>
                  {m.moment}
                </div>
                <h3 className="text-lg font-medium text-stone-800">
                  {m.songTitle || <span className="text-red-400 italic">Música não definida</span>}
                </h3>
                {m.artist && <p className="text-xs text-stone-500">{m.artist}</p>}
                {m.link && (
                  <a href={m.link} target="_blank" rel="noopener noreferrer" className="text-[10px] text-wedding-rose hover:underline flex items-center gap-1 mt-1">
                    <ExternalLink size={10} /> Ver música
                  </a>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 transition-opacity">
              <button onClick={() => startEdit(m)} className="p-2 text-stone-400 hover:text-wedding-gold transition-colors">
                <Edit2 size={18} />
              </button>
              <button onClick={() => removeItem(m.id)} className="p-2 text-stone-400 hover:text-red-500 transition-colors">
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
