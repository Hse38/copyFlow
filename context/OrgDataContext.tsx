'use client'

import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from 'react'
import {
  database,
  ref,
  onValue,
  set,
  get
} from '@/lib/firebase'
import orgJsonData from '@/data/org.json'

// Development'ta localStorage, production'da Firebase kullan
// Environment variable ile manuel kontrol: NEXT_PUBLIC_USE_LOCAL_ONLY=true (localStorage zorla kullan)
// Production'da (Vercel) otomatik Firebase kullanılır
const getUseLocalOnly = () => {
  if (typeof window === 'undefined') {
    // SSR: Sadece env variable kontrolü - production'da her zaman Firebase
    const useLocal = process.env.NEXT_PUBLIC_USE_LOCAL_ONLY === 'true'
    return useLocal
  }
  
  // Client-side: hostname kontrolü - localhost değilse her zaman Firebase kullan!
  const hostname = window.location.hostname
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.startsWith('127.')
  const forceLocal = process.env.NEXT_PUBLIC_USE_LOCAL_ONLY === 'true'
  
  // ÖNEMLİ: Production'da (localhost değilse) her zaman Firebase kullan!
  // Sadece localhost'ta ve forceLocal true ise localStorage kullan
  const useLocal = forceLocal || isLocalhost
  
  // Debug log - Production'da özellikle önemli
  const isProduction = !isLocalhost
  console.log('═══════════════════════════════════════════════════════════')
  console.log('🔍 DATA STORAGE MODE DETECTION')
  console.log('═══════════════════════════════════════════════════════════')
  console.log('  📍 Hostname:', hostname)
  console.log('  🔧 USE_LOCAL_ONLY:', useLocal)
  console.log('  💾 Storage Mode:', useLocal ? '⚠️ localStorage' : '✅ Firebase')
  console.log('  🌐 Environment:', isProduction ? 'PRODUCTION' : 'DEVELOPMENT')
  console.log('  🎯 Force Local:', forceLocal)
  console.log('  ⚙️  NEXT_PUBLIC_USE_LOCAL_ONLY:', process.env.NEXT_PUBLIC_USE_LOCAL_ONLY || '(not set)')
  console.log('═══════════════════════════════════════════════════════════')
  
  if (isProduction && !useLocal) {
    console.log('✅✅✅ PRODUCTION MODU: FIREBASE AKTİF! ✅✅✅')
    console.log('   Veriler Firebase\'den yüklenecek')
  } else if (useLocal) {
    console.log('⚠️ LOCAL MODU: localStorage kullanılıyor')
    console.log('   Veriler localStorage\'dan yüklenecek')
  }
  
  return useLocal
}

const USE_LOCAL_ONLY = getUseLocalOnly()

// Types
export interface Person {
  id: string
  name: string
  title?: string
  email?: string
  phone?: string
  notes?: string
  cvFileName?: string
  cvData?: string  // Base64 encoded file
  photoData?: string  // Base64 encoded photo
  color?: string // Kart rengi (blue, red, green, purple, orange, pink)
  university?: string // Üniversite
  department?: string // Bölüm
  jobDescription?: string // İş Kalemleri / Görev Tanımı
  yearsOfService?: string // Çalışma süresi (örn: "2 yıl", "6 ay")
  personalLink?: string // Kişisel link (LinkedIn, website, vb.)
  startDate?: string // İşe giriş tarihi
  jobDescriptionLinks?: string | string[] // Görev tanımı linkleri (URL veya URL array)
  hireDate?: string // İşe giriş tarihi (alternatif isim)
  seniority?: string // Kıdem / Çalışma süresi (alternatif isim)
  jobDescriptionLink?: string // Görev tanımı linki (tekil, alternatif isim)
}

export interface SubUnit {
  id: string
  title: string
  people: Person[]
  responsibilities: string[]
  description?: string  // Birim açıklaması
  normKadro?: number  // Olması gereken kişi sayısı
  deputyId?: string  // Hangi koordinatör yardımcısına bağlı (opsiyonel)
}

export interface Deputy {
  id: string
  name: string
  title: string
  responsibilities: string[]
  color?: string
  university?: string
  department?: string
  hireDate?: string
  seniority?: string
  jobDescription?: string
  jobDescriptionLink?: string
  email?: string
  phone?: string
  notes?: string
  cvFileName?: string
  cvData?: string
  photoData?: string
}

export interface Coordinator {
  id: string
  title: string
  description: string
  responsibilities: string[]
  position: { x: number; y: number }
  parent: string
  hasDetailPage?: boolean
  coordinator?: {
    name: string
    title: string
    color?: string
    university?: string
    department?: string
    hireDate?: string
    seniority?: string
    jobDescription?: string
    jobDescriptionLink?: string
    email?: string
    phone?: string
    notes?: string
    cvFileName?: string
    cvData?: string
    photoData?: string
  }
  deputies: Deputy[]
  subUnits: SubUnit[]
  people?: Person[]
  linkedSchemaId?: string
  normKadro?: number  // Koordinatörlük düzeyinde olması gereken kişi sayısı
}

export interface MainCoordinator {
  id: string
  title: string
  description: string
  type: string
  position: { x: number; y: number }
  parent: string | null
}

export interface Executive {
  id: string
  name: string
  title: string
  type: string
  position: { x: number; y: number }
  parent: string
}

export interface Management {
  id: string
  name: string
  title: string
  type: string
  position: { x: number; y: number }
}

export interface CityPersonnel {
  id: string
  city: string
  ilSorumlusu?: Person  // İl Sorumlusu
  deneyapSorumlusu?: Person  // Deneyap Sorumlusu
  people?: Person[]  // Diğer personel (opsiyonel, geriye uyumluluk için)
}

export interface RegionPersonnel {
  id: string
  region: string  // Marmara, İç Anadolu, Ege, vb.
  bolgeSorumlusu?: Person  // Bölge Sorumlusu
}

export interface OrgData {
  management: Management[]
  executives: Executive[]
  mainCoordinators: MainCoordinator[]
  coordinators: Coordinator[]
  cityPersonnel?: CityPersonnel[]  // Toplumsal Çalışmalar şehir bazlı personel
  regionPersonnel?: RegionPersonnel[]  // Bölge sorumluları
}

export interface Project {
  id: string
  name: string
  createdAt: number
  isMain?: boolean
}

interface OrgDataContextType {
  data: OrgData
  projects: Project[]
  activeProjectId: string
  isLocked: boolean
  positions: Record<string, { x: number; y: number }>
  /** Firebase'den pozisyon snapshot'ı alındı (veya localStorage yüklendi). Node'lar buna göre render edilir, kayma olmaz. */
  positionsSnapshotReceived: boolean
  customConnections: Array<{ 
    source: string; 
    target: string; 
    sourceHandle?: string; 
    targetHandle?: string;
    waypoints?: Array<{ x: number; y: number }>;
    data?: any;
  }>
  isLoading: boolean
  updateCoordinator: (id: string, updates: Partial<Coordinator>) => void
  addSubUnit: (coordinatorId: string, subUnit: Omit<SubUnit, 'id'>) => void
  addDeputy: (coordinatorId: string, deputy: Omit<Deputy, 'id'>) => void
  addResponsibility: (coordinatorId: string, responsibility: string) => void
  addPerson: (coordinatorId: string, subUnitId: string, person: Omit<Person, 'id'>) => void
  updatePerson: (coordinatorId: string, subUnitId: string, personId: string, updates: Partial<Person>) => void
  deletePerson: (coordinatorId: string, subUnitId: string, personId: string) => void
  movePerson: (fromCoordinatorId: string, fromSubUnitId: string, personId: string, toCoordinatorId: string, toSubUnitId: string) => void // Personel taşıma (birim değiştirme)
  deleteSubUnit: (coordinatorId: string, subUnitId: string) => void
  deleteDeputy: (coordinatorId: string, deputyId: string) => void
  deleteCoordinator: (id: string) => void
  deleteNode: (id: string, nodeType: string) => void
  addCoordinator: (parentId: string, coordinator: Omit<Coordinator, 'id'> & { position?: { x: number; y: number } }) => void
  addManagement: (management: Omit<Management, 'id'>) => void
  addExecutive: (executive: Omit<Executive, 'id'>) => void
  updateExecutive: (id: string, updates: Partial<Executive>) => void
  addMainCoordinator: (mainCoordinator: Omit<MainCoordinator, 'id'>) => void
  addSubUnitResponsibility: (coordinatorId: string, subUnitId: string, responsibility: string) => void
  linkSchemaToCoordinator: (schemaId: string, coordinatorId: string) => void
  unlinkSchemaFromCoordinator: (coordinatorId: string) => void
  getLinkedSchemaData: (schemaId: string) => OrgData | null
  updateSubUnit: (coordinatorId: string, subUnitId: string, updates: Partial<SubUnit>) => void
  // Şehir personel fonksiyonları
  addCityPerson: (city: string, role: 'ilSorumlusu' | 'deneyapSorumlusu', person: Omit<Person, 'id'>) => void
  updateCityPerson: (city: string, role: 'ilSorumlusu' | 'deneyapSorumlusu', personId: string, updates: Partial<Person>) => void
  deleteCityPerson: (city: string, role: 'ilSorumlusu' | 'deneyapSorumlusu', personId: string) => void
  getCityPersonnel: () => CityPersonnel[]
  // Bölge personel fonksiyonları
  addRegionPerson: (region: string, person: Omit<Person, 'id'>) => void
  updateRegionPerson: (region: string, personId: string, updates: Partial<Person>) => void
  deleteRegionPerson: (region: string, personId: string) => void
  getRegionPersonnel: () => RegionPersonnel[]
  getAllPersonnel: () => Array<{
    person: Person
    type: 'coordinator' | 'deputy' | 'subunit-person' | 'city-person'
    coordinatorId?: string
    coordinatorTitle?: string
    subUnitId?: string
    subUnitTitle?: string
    city?: string
    role?: 'ilSorumlusu' | 'deneyapSorumlusu' // Şehir personeli için role
  }> // Tüm personeli getir (koordinatör, deputy, alt birim personeli, şehir personeli)
  resetToEmpty: () => void
  restoreData: (data: OrgData) => void // Undo/Redo için
  saveData: () => void
  loadData: () => void
  syncLocalToFirebase: () => Promise<{ success: boolean; projectId: string } | undefined> // Lokaldeki verileri Firebase'e yükle
  syncInitialDataToFirebase: () => Promise<{ success: boolean; projectId: string } | undefined> // InitialData'yı direkt Firebase'e yükle
  addKureToFirebase: () => Promise<{ success: boolean } | undefined> // Firebase'deki executives'e Küre Koordinatörlüğü ekle
  addKureCoordinatorToFirebase: () => Promise<{ success: boolean } | undefined> // Firebase'e Küre Koordinatörlüğü coordinator'ını ekle
  setActiveProject: (projectId: string) => void
  createProject: (name: string, isMain?: boolean) => void
  deleteProject: (projectId: string) => void
  setLocked: (locked: boolean) => void
  updatePositions: (newPositions: Record<string, { x: number; y: number }>) => void
  addConnection: (connection: { 
    source: string; 
    target: string; 
    sourceHandle?: string; 
    targetHandle?: string;
    waypoints?: Array<{ x: number; y: number }>;
    data?: any;
  }) => void
  removeConnection: (source: string, target: string) => void
  pushConnectionsToFirebase: (connections: Array<{ source: string; target: string; sourceHandle?: string; targetHandle?: string; waypoints?: Array<{ x: number; y: number }>; data?: any }>) => void
  savedViewport: { x: number; y: number; zoom: number } | null
  saveViewportToFirebase: (viewport: { x: number; y: number; zoom: number }) => void
  /** Açık olan birim (alt açılıp kapanan) - Firebase'de saklanır, herkes aynı görür */
  expandedCoordinatorId: string | null
  setExpandedCoordinatorId: (id: string | null) => void
  updateConnection: (source: string, target: string, updates: {
    sourceHandle?: string;
    targetHandle?: string;
    waypoints?: Array<{ x: number; y: number }>;
    data?: any;
  }) => void
}

const OrgDataContext = createContext<OrgDataContextType | null>(null)

// Initial data from org.json structure
const initialDataLegacy: OrgData = {
  management: [
    {
      id: "selcuk-bayraktar",
      name: "Selçuk Bayraktar",
      title: "Mütevelli Heyeti Başkanı",
      type: "chairman",
      position: { x: 700, y: 50 }
    }
  ],
  executives: [
    {
      id: "toplumsal-calismalar",
      name: "Toplumsal Çalışmalar Koordinatörlüğü",
      title: "Koordinatörlük",
      type: "special",
      position: { x: 50, y: 50 },
      parent: "selcuk-bayraktar"
    },
    {
      id: "kure",
      name: "Küre Koordinatörlüğü",
      title: "Koordinatörlük",
      type: "special",
      position: { x: 1350, y: 50 },
      parent: "selcuk-bayraktar"
    },
    {
      id: "elvan-kuzucu",
      name: "Elvan Kuzucu Hıdır",
      title: "Genel Müdür Yardımcısı",
      type: "executive",
      position: { x: 350, y: 180 },
      parent: "selcuk-bayraktar"
    },
    {
      id: "muhammet-saymaz",
      name: "Muhammet Saymaz",
      title: "Genel Müdür Yardımcısı",
      type: "executive",
      position: { x: 1050, y: 180 },
      parent: "selcuk-bayraktar"
    }
  ],
  mainCoordinators: [
    {
      id: "t3-vakfi-koordinatorlukleri",
      title: "T3 Vakfı Koordinatörlükleri",
      description: "T3 Vakfı bünyesindeki tüm koordinatörlükler",
      type: "main-coordinator",
      position: { x: 200, y: 320 },
      parent: "elvan-kuzucu"
    },
    {
      id: "teknofest-koordinatorlukleri",
      title: "Teknofest Koordinatörlükleri",
      description: "Teknofest etkinlikleri koordinatörlükleri",
      type: "main-coordinator",
      position: { x: 1200, y: 320 },
      parent: "muhammet-saymaz"
    },
    {
      id: "t3-teknofest-koordinatorlukleri",
      title: "T3 Vakfı / Teknofest Koordinatörlükleri",
      description: "Her iki yapıya da hizmet veren koordinatörlükler",
      type: "main-coordinator",
      position: { x: 700, y: 900 },
      parent: null
    }
  ],
  coordinators: [
    {
      id: "satin-alma",
      title: "Satın Alma Birimi",
      description: "Satın alma ve tedarik işlemleri",
      responsibilities: ["Tedarikçi yönetimi", "Satın alma süreçleri", "Fiyat müzakereleri", "Sözleşme yönetimi"],
      position: { x: -100, y: 480 },
      parent: "t3-vakfi-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "bursiyer",
      title: "Bursiyer Koordinatörlüğü",
      description: "Burs programları yönetimi",
      responsibilities: ["Bursiyer Seçme ve Yerleştirme Süreçleri", "Bursiyer Dokümantasyon ve Süreç Takibi", "Operasyonel Bursiyer Yönetimi", "Etkinlik, Ödeme ve Destek Süreçleri"],
      position: { x: 100, y: 480 },
      parent: "t3-vakfi-koordinatorlukleri",
      hasDetailPage: true,
      coordinator: {
        name: "Erkut Kalakavan",
        title: "Bursiyer Koordinatörü"
      },
      deputies: [],
      people: [
        {
          id: "burs1",
          name: "Muhammet Ali Demir",
          jobDescription: "Bursiyer Seçme ve Yerleştirme Süreçleri\nBursiyer Dokümantasyon ve Süreç Takibi\nOperasyonel Bursiyer Yönetimi\nEtkinlik, Ödeme ve Destek Süreçleri"
        },
        {
          id: "burs2",
          name: "Nur Turhal",
          jobDescription: "Bursiyer Seçme ve Yerleştirme Süreçleri\nBursiyer Dokümantasyon ve Süreç Takibi\nOperasyonel Bursiyer Yönetimi\nEtkinlik, Ödeme ve Destek Süreçleri"
        }
      ],
      subUnits: []
    },
    {
      id: "mimari-tasarim",
      title: "Mimari Tasarım ve Planlama Koordinatörlüğü",
      description: "Mekan tasarımı ve planlama",
      responsibilities: ["Mekan tasarımları", "Proje planlaması", "İnşaat koordinasyonu", "Teknik çizimler"],
      position: { x: 300, y: 480 },
      parent: "t3-vakfi-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "insan-kaynaklari",
      title: "İnsan Kaynakları Koordinatörlüğü",
      description: "İnsan kaynakları yönetimi",
      responsibilities: ["İşe alım süreçleri", "Performans yönetimi", "Eğitim ve gelişim", "Özlük işleri"],
      position: { x: 500, y: 480 },
      parent: "t3-vakfi-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "t3-girisim-merkezi",
      title: "T3 Girişim Merkezi Koordinatörlüğü",
      description: "Girişimcilik ve inovasyon merkezi yönetimi",
      responsibilities: ["Girişimcilik programları yönetimi", "Startup destekleme", "Mentor ağı koordinasyonu", "Demo Day organizasyonları"],
      position: { x: -100, y: 620 },
      parent: "t3-vakfi-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "egitim-arge",
      title: "Eğitim ve AR-GE Koordinatörlüğü",
      description: "Eğitim programları ve araştırma geliştirme",
      responsibilities: ["Eğitim müfredatı geliştirme", "AR-GE projeleri yönetimi", "Akademik işbirlikleri", "İnovasyon araştırmaları"],
      position: { x: 100, y: 620 },
      parent: "t3-vakfi-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "muhasebe",
      title: "Muhasebe Birimi",
      description: "Mali işler ve muhasebe",
      responsibilities: ["Muhasebe kayıtları", "Mali raporlama", "Bütçe takibi", "Vergi işlemleri"],
      position: { x: 300, y: 620 },
      parent: "t3-vakfi-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "bilisim-teknolojileri",
      title: "Bilişim Teknolojileri Koordinatörlüğü",
      description: "IT altyapı ve yazılım yönetimi",
      responsibilities: ["IT altyapı yönetimi", "Yazılım geliştirme", "Siber güvenlik", "Teknik destek"],
      position: { x: 500, y: 620 },
      parent: "t3-vakfi-koordinatorlukleri",
      hasDetailPage: true,
      deputies: [],
      people: [
        {
          id: "bt1",
          name: "Hüseyin Ocak",
          jobDescription: "Yazılım Geliştirme ve Teknik Bakım\nDijital Altyapı ve Sistem Sürekliliği\nProje Yönetimi ve Teknik Koordinasyon\nGüvenlik, Sistem ve Performans İzleme"
        },
        {
          id: "bt2",
          name: "Hakan Sandıkçı",
          jobDescription: "Yazılım Geliştirme ve Teknik Bakım\nDijital Altyapı ve Sistem Sürekliliği\nProje Yönetimi ve Teknik Koordinasyon\nGüvenlik, Sistem ve Performans İzleme"
        },
        {
          id: "bt3",
          name: "Büşra Köseoğlu Dağgez",
          jobDescription: "Yazılım Geliştirme ve Teknik Bakım\nDijital Altyapı ve Sistem Sürekliliği\nProje Yönetimi ve Teknik Koordinasyon\nGüvenlik, Sistem ve Performans İzleme"
        },
        {
          id: "bt4",
          name: "Merve Camadan",
          jobDescription: "Yazılım Geliştirme ve Teknik Bakım\nDijital Altyapı ve Sistem Sürekliliği\nProje Yönetimi ve Teknik Koordinasyon\nGüvenlik, Sistem ve Performans İzleme"
        },
        {
          id: "bt5",
          name: "Furkan Ayrı",
          jobDescription: "Yazılım Geliştirme ve Teknik Bakım\nDijital Altyapı ve Sistem Sürekliliği\nProje Yönetimi ve Teknik Koordinasyon\nGüvenlik, Sistem ve Performans İzleme"
        }
      ],
      subUnits: []
    },
    {
      id: "teknofest-yarismalar",
      title: "Teknofest Yarışmalar Koordinatörlüğü",
      description: "Teknoloji yarışmaları yönetimi",
      responsibilities: ["Yarışma organizasyonu", "Jüri koordinasyonu", "Başvuru yönetimi", "Ödül törenleri"],
      position: { x: -100, y: 760 },
      parent: "t3-vakfi-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "deneyap-koordinatorlugu",
      title: "DENEYAP Koordinatörlüğü",
      description: "DENEYAP Teknoloji Atölyeleri yönetimi",
      responsibilities: ["Eğitim, satış ve operasyon süreçlerinin koordinasyonu", "Komisyonlar arası çalışma ve karar süreçlerinin yönetimi", "Okul yönetimi ve ana kural/planlama sorumlulukları"],
      position: { x: 100, y: 760 },
      parent: "t3-vakfi-koordinatorlukleri",
      hasDetailPage: true,
      coordinator: {
        name: "Barış Anıl",
        title: "DENEYAP Koordinatörü"
      },
      deputies: [
        {
          id: "gamze-cetisyer",
          name: "Gamze Çetişyer",
          title: "Koordinatör Yardımcısı",
          responsibilities: ["Eğitim ve Tedarik Süreçleri"]
        },
        {
          id: "oya-tofekci",
          name: "Oya Zeynep Tofekçi",
          title: "Koordinatör Yardımcısı",
          responsibilities: ["DENEYAP lojistik ve medya yönetimi"]
        }
      ],
      subUnits: [
        {
          id: "egitim-programlari",
          title: "Eğitim Programları Koordinasyonu",
          people: [{ id: "d1", name: "Kenan Yıldız", jobDescription: "Eğitim müfredatı ve yarış beceri dörtimi\nEğitim ve beceri dönütümü kontrolü\nEğitim personel ve işletim koordinasyonu" }],
          responsibilities: ["Eğitim müfredatı yönetimi", "Yarış beceri dörtimi"]
        },
        {
          id: "egitimci-yonetici",
          title: "Eğitimci, Yönetici ve Barikat Koordinasyonu",
          people: [{ id: "d2", name: "Kubilay Kulibeş", jobDescription: "Eğitimci ve yönetici koordinasyonu\nBarikat süreçlerinin yönetimi" }],
          responsibilities: ["Eğitimci koordinasyonu", "Barikat süreçleri"]
        },
        {
          id: "egitmen-komisyonu",
          title: "Eğitmen Komisyonu",
          people: [
            { id: "d3", name: "Sümeyye Demir", jobDescription: "Eğitmen işlemleri\nEğitmen yönlendirme ve planlama\nEğitmen performans ve değerlendirme süreçleri" },
            { id: "d4", name: "Yeşim Yannaz", jobDescription: "Eğitmen işlemleri\nEğitmen yönlendirme ve planlama\nEğitmen performans ve değerlendirme süreçleri" }
          ],
          responsibilities: ["Eğitmen yönlendirme", "Performans değerlendirme"]
        },
        {
          id: "satis-ideri-komisyonu",
          title: "Satış-İderi Komisyonu",
          people: [
            { id: "d5", name: "Muhammet Enes Köroğlu", jobDescription: "Satış işlemleri\nİderi süreç yönetimi" },
            { id: "d6", name: "Hatice Milas", jobDescription: "Satış işlemleri\nİderi süreç yönetimi" },
            { id: "d7", name: "Aleli", jobDescription: "Satış işlemleri\nİderi süreç yönetimi" }
          ],
          responsibilities: ["Satış işlemleri", "İderi süreç yönetimi"]
        },
        {
          id: "tedarik-komisyonu",
          title: "Tedarik Komisyonu",
          people: [{ id: "d8", name: "Haluk Miraç", jobDescription: "Tedarik süreçlerinin yönetimi\nMalzeme takibi" }],
          responsibilities: ["Tedarik süreçleri", "Malzeme takibi"]
        },
        {
          id: "ogrenci-komisyonu",
          title: "Öğrenci Komisyonu",
          people: [{ id: "d9", name: "Yusuf Şakar", jobDescription: "Öğrenci seçme ve kayıt süreçleri\nOKS kayıt güncellemeleri ve koordinasyonu" }],
          responsibilities: ["Öğrenci seçme ve kayıt", "OKS koordinasyonu"]
        }
      ]
    },
    {
      id: "deneyap-kart",
      title: "DENEYAP Kart Birimi",
      description: "DENEYAP Kart üretim ve dağıtım",
      responsibilities: ["Kart üretimi koordinasyonu", "Dağıtım planlaması", "Stok yönetimi", "Kalite kontrol"],
      position: { x: 300, y: 760 },
      parent: "t3-vakfi-koordinatorlukleri",
      hasDetailPage: true,
      deputies: [],
      subUnits: [
        {
          id: "egitmen-egitimleri-teknik-icerik",
          title: "Eğitmen Eğitimleri ve Teknik İçerik",
          description: "Eğitmenlere yönelik teknik eğitim programları ve içerik yönetimi",
          responsibilities: [
            "Eğitmenlere yönelik teknik eğitim programlarının planlanması ve yürütülmesi",
            "Eğitim içeriklerinin teknik doğruluğunun sağlanması",
            "Kullanıcı destek süreçlerinin yönetilmesi",
            "Yazılım kütüphaneleri ve örnek uygulamaların hazırlanması",
            "Atölye ve akademi teknik operasyonlarının yürütülmesi"
          ],
          people: [
            {
              id: "bayram-er",
              name: "Bayram Er",
              title: "Eğitmen Eğitimleri ve Teknik İçerik Sorumlusu"
            }
          ]
        },
        {
          id: "gomulu-yazilim-donanim-gelistirme",
          title: "Gömülü Yazılım ve Donanım Geliştirme",
          description: "Gömülü yazılım, IDE süreçleri ve yeni kart/kit geliştirme",
          responsibilities: [
            "Gömülü yazılım ve IDE süreçlerinin yönetilmesi",
            "Yeni kart ve kit geliştirme çalışmalarının yürütülmesi",
            "Teknik dokümantasyon ve planlama süreçlerinin hazırlanması",
            "Ar-Ge ve ürün test süreçlerinin koordine edilmesi"
          ],
          people: [
            {
              id: "mehmet-akif-erdem",
              name: "Mehmet Akif Erdem",
              title: "Gömülü Yazılım ve Donanım Geliştirme Sorumlusu"
            }
          ]
        },
        {
          id: "icerik-iletisim-organizasyon",
          title: "İçerik, İletişim ve Organizasyon",
          description: "İçerik üretimi, tanıtım, etkinlik organizasyonu ve dijital iletişim",
          responsibilities: [
            "İçerik ve tanıtım süreçlerinin yönetilmesi",
            "Etkinlik ve organizasyon planlamalarının yürütülmesi",
            "Akademi ve eğitim operasyonlarının koordine edilmesi",
            "Sosyal medya ve dijital iletişim faaliyetlerinin yönetimi"
          ],
          people: [
            {
              id: "gamze-tuzane",
              name: "Gamze Tuzane",
              title: "İçerik, İletişim ve Organizasyon Sorumlusu"
            }
          ]
        },
        {
          id: "yazilim-teknik-destek-uygulama",
          title: "Yazılım, Teknik Destek ve Uygulama",
          description: "Yazılım güncellemeleri, teknik destek ve uygulama yönetimi",
          responsibilities: [
            "Yazılım güncelleme ve test süreçlerinin yürütülmesi",
            "Teknik destek ve atölye operasyonlarının yönetimi",
            "Kit ve kart uygulamalarının sahaya alınması",
            "Eğitim ve yarışmalar için teknik destek sağlanması"
          ],
          people: [
            {
              id: "nazmi-aras",
              name: "Nazmi Aras",
              title: "Yazılım, Teknik Destek ve Uygulama Sorumlusu"
            }
          ]
        }
      ]
    },
    {
      id: "teknofest-ulasim",
      title: "Teknofest Ulaşım Koordinatörlüğü",
      description: "Teknofest etkinlik ulaşım lojistiği",
      responsibilities: ["Ulaşım planlaması", "Araç koordinasyonu", "Katılımcı transferleri", "Lojistik yönetimi"],
      position: { x: 1000, y: 480 },
      parent: "teknofest-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "teknofest-satis-pazarlama",
      title: "Teknofest Satış ve Pazarlama Koordinatörlüğü",
      description: "Pazarlama ve sponsorluk yönetimi",
      responsibilities: ["Sponsorluk yönetimi", "Pazarlama stratejisi", "Marka yönetimi", "Satış operasyonları"],
      position: { x: 1200, y: 480 },
      parent: "teknofest-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "teknofest-fuar",
      title: "Teknofest Fuar Koordinatörlüğü",
      description: "Fuar alanı ve sergi yönetimi",
      responsibilities: ["Fuar alanı tasarımı", "Stand koordinasyonu", "Sergi düzenlemesi", "Katılımcı ilişkileri"],
      position: { x: 1140, y: 400 },
      parent: "teknofest-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "teknofest-yarismalar-tf",
      title: "Teknofest Yarışmalar Koordinatörlüğü",
      description: "Teknofest yarışmaları yönetimi",
      responsibilities: ["Yarışma organizasyonu", "Jüri koordinasyonu", "Başvuru yönetimi", "Ödül törenleri"],
      position: { x: 1050, y: 620 },
      parent: "teknofest-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "teknofest-operasyon",
      title: "Teknofest Operasyon Koordinatörlüğü",
      description: "Etkinlik operasyonları yönetimi",
      responsibilities: ["Saha operasyonları", "Güvenlik koordinasyonu", "Teknik altyapı", "Acil durum yönetimi"],
      position: { x: 1250, y: 620 },
      parent: "teknofest-koordinatorlukleri",
      deputies: [],
      subUnits: []
    },
    {
      id: "idari-isler",
      title: "İdari İşler Koordinatörlüğü",
      description: "İdari işler ve genel hizmetler",
      responsibilities: ["Genel idari işler", "Ofis yönetimi", "Tedarik süreçleri", "Tesis yönetimi"],
      position: { x: 500, y: 1050 },
      parent: "t3-teknofest-koordinatorlukleri",
      hasDetailPage: true,
      deputies: [],
      subUnits: [
        {
          id: "teknik-destek-altyapi",
          title: "Teknik Destek ve Altyapı Birimi",
          description: "Teknik destek, altyapı operasyonları ve bina yönetimi",
          responsibilities: [
            "Teknik destek ve altyapı operasyonlarının yürütülmesi",
            "Bina ve donanım takip süreçlerinin yönetilmesi",
            "Arıza ve bakım faaliyetlerinin planlanması ve takibi",
            "Altyapı sürekliliğinin sağlanması"
          ],
          people: [
            {
              id: "nihat-kagit",
              name: "Nihat Kağıt",
              title: "Teknik Destek ve Altyapı Sorumlusu"
            }
          ]
        },
        {
          id: "deneyap-atolyeleri-itu-girisim",
          title: "Deneyap Atölyeleri ve İTÜ Girişim Merkezi",
          description: "Deneyap atölye operasyonları ve eğitim alanı lojistik desteği",
          responsibilities: [
            "Deneyap atölye operasyonlarının yürütülmesi",
            "Eğitim alanı lojistik destek süreçlerinin yönetilmesi",
            "Atölye donanım yönetiminin sağlanması",
            "Eğitim süreçleri operasyon takibinin yapılması"
          ],
          people: [
            {
              id: "yusuf-kirik",
              name: "Yusuf Kirik",
              title: "Deneyap Atölyeleri ve İTÜ Girişim Merkezi Sorumlusu"
            },
            {
              id: "abdulkadir-ayar",
              name: "Abdülkadir Ayar",
              title: "Deneyap Atölyeleri ve İTÜ Girişim Merkezi Sorumlusu"
            },
            {
              id: "muhammet-karagol",
              name: "Muhammet Karagöl",
              title: "Deneyap Atölyeleri ve İTÜ Girişim Merkezi Sorumlusu"
            },
            {
              id: "omur-sayili",
              name: "Ömür Sayılı",
              title: "Deneyap Atölyeleri ve İTÜ Girişim Merkezi Sorumlusu"
            }
          ]
        },
        {
          id: "hizmet-alimlari-depo-envanter-transfer",
          title: "Hizmet Alımları, Depo, Envanter ve Transfer",
          description: "Hizmet alımı, tedarik, depo ve lojistik operasyonları",
          responsibilities: [
            "Hizmet alımı ve tedarik süreçlerinin yönetilmesi",
            "Depo ve envanter yönetiminin yürütülmesi",
            "Transfer ve lojistik operasyonlarının takibi",
            "Mağaza ve stok süreçlerinin kontrol edilmesi"
          ],
          people: [
            {
              id: "mustafa-yildiz",
              name: "Mustafa Yıldız",
              title: "Hizmet Alımları, Depo, Envanter ve Transfer Sorumlusu"
            },
            {
              id: "soner-yeniay",
              name: "Soner Yeniay",
              title: "Hizmet Alımları, Depo, Envanter ve Transfer Sorumlusu"
            },
            {
              id: "eyup-akcakaya",
              name: "Eyüp Akçakaya",
              title: "Hizmet Alımları, Depo, Envanter ve Transfer Sorumlusu"
            },
            {
              id: "omer-ercel",
              name: "Ömer Erçel",
              title: "Hizmet Alımları, Depo, Envanter ve Transfer Sorumlusu"
            },
            {
              id: "yakup",
              name: "Yakup",
              title: "Hizmet Alımları, Depo, Envanter ve Transfer Sorumlusu"
            }
          ]
        },
        {
          id: "temizlik-operasyonlari",
          title: "Temizlik Operasyonları",
          description: "Temizlik, hijyen ve mekân düzeni hizmetleri",
          responsibilities: [
            "Temizlik ve hizmet operasyonlarının yürütülmesi",
            "Hijyen ve mekân düzeninin sağlanması",
            "Günlük temizlik ve bakım faaliyetlerinin takibi",
            "Ortak alan hizmetlerinin yönetilmesi"
          ],
          people: [
            {
              id: "rukiye-hortum",
              name: "Rukiye Hortum",
              title: "Temizlik Operasyonları Sorumlusu"
            },
            {
              id: "fatma-emeksiz",
              name: "Fatma Emeksiz",
              title: "Temizlik Operasyonları Sorumlusu"
            },
            {
              id: "dondu-over",
              name: "Döndü Över",
              title: "Temizlik Operasyonları Sorumlusu"
            },
            {
              id: "aysun-kul",
              name: "Aysun Kul",
              title: "Temizlik Operasyonları Sorumlusu"
            },
            {
              id: "esma",
              name: "Esma",
              title: "Temizlik Operasyonları Sorumlusu"
            }
          ]
        },
        {
          id: "cagri-merkezi-sekreterya",
          title: "Çağrı Merkezi ve Sekreterya Birimi",
          description: "Çağrı merkezi operasyonları, sekreterya ve resepsiyon hizmetleri",
          responsibilities: [
            "Çağrı merkezi operasyonlarının yürütülmesi",
            "Sekreterya ve resepsiyon hizmetlerinin sağlanması",
            "Bilgi akışı ve yönlendirme süreçlerinin yönetilmesi",
            "TEKNOFEST kulüpleri ile iletişim ve koordinasyonun sağlanması"
          ],
          people: [
            {
              id: "hilal-celik",
              name: "Hilal Çelik",
              title: "Çağrı Merkezi ve Sekreterya Sorumlusu"
            },
            {
              id: "osman-ozdemir",
              name: "Osman Özdemir",
              title: "Çağrı Merkezi ve Sekreterya Sorumlusu"
            },
            {
              id: "busra-akbas",
              name: "Büşra Akbaş",
              title: "Çağrı Merkezi ve Sekreterya Sorumlusu"
            },
            {
              id: "bahar-kilic",
              name: "Bahar Kılıç",
              title: "Çağrı Merkezi ve Sekreterya Sorumlusu"
            }
          ]
        }
      ]
    },
    {
      id: "kurumsal-iletisim",
      title: "Kurumsal İletişim Koordinatörlüğü",
      description: "Kurumsal iletişim ve halkla ilişkiler",
      responsibilities: [
        "Kurumsal iletişim stratejisinin yönetimi",
        "Kurumsal kimlik ve marka standartlarının korunması",
        "İletişim ekipleri ve süreçlerinin koordinasyonu",
        "Medya, kriz ve paydaş iletişiminin yürütülmesi"
      ],
      position: { x: 900, y: 1050 },
      parent: "t3-teknofest-koordinatorlukleri",
      hasDetailPage: true,
      coordinator: {
        name: "Büşra COŞKUN",
        title: "Kurumsal İletişim Koordinatörü"
      },
      deputies: [
        {
          id: "meryem-hamidi",
          name: "Meryem Hamidi",
          title: "Koordinatör Yardımcısı",
          responsibilities: [
            "İletişim süreçlerinin operasyonel takibi",
            "Birimler arası koordinasyon",
            "Proje, bütçe ve takvim takibi",
            "Raporlama ve süreç iyileştirme"
          ]
        },
        {
          id: "busra-takalak",
          name: "Büşra Takalak",
          title: "Koordinatör Yardımcısı",
          responsibilities: [
            "İletişim süreçlerinin operasyonel takibi",
            "Birimler arası koordinasyon",
            "Proje, bütçe ve takvim takibi",
            "Raporlama ve süreç iyileştirme"
          ]
        }
      ],
      subUnits: [
        {
          id: "iletisim-birimi",
          title: "İletişim",
          people: [
            { id: "p1", name: "Zahide Sara Yılmaz" },
            { id: "p2", name: "Dilara Fındıkcı" },
            { id: "p3", name: "Tarkan Murat Korkmaz" }
          ],
          responsibilities: [
            "İç ve dış iletişim süreçlerinin koordinasyonu",
            "Paydaş ve kurumsal iletişim faaliyetlerinin yürütülmesi",
            "Dijital, basılı ve etkinlik iletişim içeriklerinin takibi",
            "Kurumsal kimlik ve iletişim standartlarının korunması"
          ]
        },
        {
          id: "editor-birimi",
          title: "Editör",
          people: [
            { id: "p4", name: "Zeynep Hilal Demirci" }
          ],
          responsibilities: [
            "Kurumsal içeriklerin hazırlanması ve düzenlenmesi",
            "Metinlerin dil, format ve doğruluk kontrolü",
            "Resmi yazı ve yayın metinlerinin oluşturulması",
            "İçerik kalite ve yayın standartlarının sağlanması"
          ]
        },
        {
          id: "tasarim-birimi",
          title: "Tasarım",
          people: [
            { id: "p5", name: "Merve Nur Sukas" },
            { id: "p6", name: "Betül Tüfekci" },
            { id: "p7", name: "Nedim Furkan Gönenç" }
          ],
          responsibilities: [
            "Görsel tasarım konseptlerinin geliştirilmesi ve uygulanması",
            "Kurumsal kimliğe uygun tasarım üretimi",
            "Dijital, basılı ve alan tasarımlarının hazırlanması",
            "Tasarım kalite, teknik ve marka bütünlüğünün sağlanması"
          ]
        },
        {
          id: "sosyal-medya-birimi",
          title: "Sosyal Medya",
          people: [
            { id: "p8", name: "İsmet Selim Sirkeci" }
          ],
          responsibilities: [
            "Sosyal medya içeriklerinin üretilmesi ve yönetimi",
            "Kurumsal standartlara uygun paylaşım ve onay süreçleri",
            "Canlı yayın, fotoğraf ve video içeriklerinin koordinasyonu",
            "Sosyal medya performans, etkileşim ve trend takibi"
          ]
        },
        {
          id: "basin-birimi",
          title: "Basın",
          people: [
            { id: "p9", name: "Enes Furkan Gönenç" }
          ],
          responsibilities: [
            "Basın görünürlüğü ve medya ilişkilerinin yönetimi",
            "Basın bülteni, röportaj ve yayın süreçlerinin koordinasyonu",
            "PR ajansı ve medya kuruluşlarıyla iletişim",
            "Basın takibi, arşivleme ve kriz iletişimi"
          ]
        },
        {
          id: "web-siteleri-birimi",
          title: "Web Siteleri",
          people: [
            { id: "p10", name: "Rümeysa Ersöz" },
            { id: "p11", name: "Necip Karaman" }
          ],
          responsibilities: [
            "Web sitesi ve mobil uygulama içeriklerinin yönetimi",
            "İçerik girişleri, güncellemeler ve haber akışı takibi",
            "Dijital platformlarda medya, yayın ve canlı yayın koordinasyonu",
            "Dijital içerik kalite ve kullanıcı deneyimi iyileştirme"
          ]
        }
      ]
    },
    {
      id: "kure-koordinatorlugu",
      title: "KÜRE KOORDINATÖRLÜĞÜ",
      description: "İçerik üretimi, redaksiyon ve yayın standartları yönetimi",
      responsibilities: [
        "İçerik üretimi ve redaksiyon",
        "Bilgi doğrulama ve kaynak denetimi",
        "Yapay zeka içerik kontrolü",
        "SEO ve yayın standartlarının uygulanması"
      ],
      position: { x: 1350, y: 300 },
      parent: "kure",
      hasDetailPage: true,
      deputies: [],
      subUnits: [
        {
          id: "kure-birimi",
          title: "KÜRE",
          people: [
            { id: "kure-1", name: "Duygu Şahinler" },
            { id: "kure-2", name: "Ayşe Aslıhan Yoran" },
            { id: "kure-3", name: "Meryem Şentürk Çoban" },
            { id: "kure-4", name: "Burak Enes" },
            { id: "kure-5", name: "Onur Çolak" },
            { id: "kure-6", name: "Yusuf Bilal Akkaya" },
            { id: "kure-7", name: "Nazlıcan Kemer Kaya" },
            { id: "kure-8", name: "Nurten Yalçın" },
            { id: "kure-9", name: "Hamza Aktay" },
            { id: "kure-10", name: "Burcu Sandıkçı" },
            { id: "kure-11", name: "Zozan Demirci" },
            { id: "kure-12", name: "Sadullah Bora Yıldırım" }
          ],
          responsibilities: [
            "İçerik üretimi ve redaksiyon",
            "Bilgi doğrulama ve kaynak denetimi",
            "Yapay zeka içerik kontrolü",
            "SEO ve yayın standartlarının uygulanması"
          ],
          description: "Küre birimi içerik üretimi ve yayın standartları"
        }
      ]
    }
  ]
}

// Lokal org.json'dan oku (yeni format: { orgData, positions } veya eski: sadece org verisi)
const orgJsonAny = orgJsonData as unknown as Record<string, unknown>
const initialDataRaw: OrgData = ((orgJsonAny?.orgData ?? orgJsonAny) as OrgData)
/** org.json içindeki tüm pozisyonlar (ana + alt birim detail-*) - Firebase boşken kullanılır, başka PC'de aynı düzen gelsin */
const initialPositionsFromFile: Record<string, { x: number; y: number }> =
  (orgJsonAny?.positions && typeof orgJsonAny.positions === 'object' && !Array.isArray(orgJsonAny.positions))
    ? (orgJsonAny.positions as Record<string, { x: number; y: number }>)
    : {}

// Küre Koordinatörlüğü coordinator'ını ekle (org.json'da yoksa)
if (!initialDataRaw.coordinators?.find((c: Coordinator) => c.id === 'kure-koordinatorlugu')) {
  const kureCoordinator: Coordinator = {
    id: "kure-koordinatorlugu",
    title: "KÜRE KOORDINATÖRLÜĞÜ",
    description: "İçerik üretimi, redaksiyon ve yayın standartları yönetimi",
    responsibilities: [
      "İçerik üretimi ve redaksiyon",
      "Bilgi doğrulama ve kaynak denetimi",
      "Yapay zeka içerik kontrolü",
      "SEO ve yayın standartlarının uygulanması"
    ],
    position: { x: 1350, y: 300 },
    parent: "kure",
    hasDetailPage: true,
    deputies: [],
    subUnits: [
      {
        id: "kure-birimi",
        title: "KÜRE",
        people: [
          { id: "kure-1", name: "Duygu Şahinler" },
          { id: "kure-2", name: "Ayşe Aslıhan Yoran" },
          { id: "kure-3", name: "Meryem Şentürk Çoban" },
          { id: "kure-4", name: "Burak Enes" },
          { id: "kure-5", name: "Onur Çolak" },
          { id: "kure-6", name: "Yusuf Bilal Akkaya" },
          { id: "kure-7", name: "Nazlıcan Kemer Kaya" },
          { id: "kure-8", name: "Nurten Yalçın" },
          { id: "kure-9", name: "Hamza Aktay" },
          { id: "kure-10", name: "Burcu Sandıkçı" },
          { id: "kure-11", name: "Zozan Demirci" },
          { id: "kure-12", name: "Sadullah Bora Yıldırım" }
        ],
        responsibilities: [
          "İçerik üretimi ve redaksiyon",
          "Bilgi doğrulama ve kaynak denetimi",
          "Yapay zeka içerik kontrolü",
          "SEO ve yayın standartlarının uygulanması"
        ],
        description: "Küre birimi içerik üretimi ve yayın standartları"
      }
    ]
  }
  
  // Coordinators array'ini başlat (yoksa)
  if (!initialDataRaw.coordinators) {
    initialDataRaw.coordinators = []
  }
  
  // Küre coordinator'ını ekle
  initialDataRaw.coordinators.push(kureCoordinator)
  console.log('✅ Küre Koordinatörlüğü coordinator\'ı initialDataRaw\'a eklendi')
}

// Duplicate ID'leri temizle - utility function (component dışında, stable referans için)
function cleanDuplicateIds(orgData: OrgData): OrgData {
  const cleaned = { ...orgData }
  
  // Coordinators'daki duplicate ID'leri temizle
  const seenCoordIds = new Set<string>()
  const uniqueCoordinators: Coordinator[] = []
  let duplicateCount = 0
  
  cleaned.coordinators.forEach((coord, index) => {
    if (seenCoordIds.has(coord.id)) {
      // Duplicate ID bulundu, yeni unique ID oluştur
      const newId = `coord-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 9)}`
      console.warn(`⚠️ Duplicate coordinator ID found: "${coord.id}" -> renamed to "${newId}"`)
      uniqueCoordinators.push({ ...coord, id: newId })
      duplicateCount++
    } else {
      seenCoordIds.add(coord.id)
      uniqueCoordinators.push(coord)
    }
  })
  
  if (duplicateCount > 0) {
    console.warn(`⚠️ Cleaned ${duplicateCount} duplicate coordinator ID(s)`)
    cleaned.coordinators = uniqueCoordinators
  }
  
  // Main coordinators'daki duplicate ID'leri temizle
  const seenMainCoordIds = new Set<string>()
  const uniqueMainCoordinators: MainCoordinator[] = []
  let duplicateMainCount = 0
  
  cleaned.mainCoordinators.forEach((coord, index) => {
    if (seenMainCoordIds.has(coord.id)) {
      const newId = `maincoord-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 9)}`
      console.warn(`⚠️ Duplicate main coordinator ID found: "${coord.id}" -> renamed to "${newId}"`)
      uniqueMainCoordinators.push({ ...coord, id: newId })
      duplicateMainCount++
    } else {
      seenMainCoordIds.add(coord.id)
      uniqueMainCoordinators.push(coord)
    }
  })
  
  if (duplicateMainCount > 0) {
    console.warn(`⚠️ Cleaned ${duplicateMainCount} duplicate main coordinator ID(s)`)
    cleaned.mainCoordinators = uniqueMainCoordinators
  }
  
  return cleaned
}

const initialData = cleanDuplicateIds(initialDataRaw)

// Koordinatörler (beyaz kutular) sarı sıranın altında kalsın - Firebase'den gelen bozuk y değerlerini düzelt
const COORD_MIN_Y = 650
function sanitizePositions(val: Record<string, { x: number; y: number }> | null): Record<string, { x: number; y: number }> {
  if (!val || typeof val !== 'object') return {}
  const coordIds = new Set((initialData.coordinators || []).map((c: Coordinator) => c.id))
  const out: Record<string, { x: number; y: number }> = {}
  for (const id of Object.keys(val)) {
    const pos = val[id]
    if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') continue
    if (coordIds.has(id) && pos.y < COORD_MIN_Y) {
      const def = initialData.coordinators?.find((c: Coordinator) => c.id === id)
      out[id] = def?.position ? { ...def.position } : { x: pos.x, y: 850 }
    } else {
      out[id] = pos
    }
  }
  return out
}

/** Firebase pozisyonlarına org.json'daki alt birim (detail-*) pozisyonlarını ekle/override et - alt nodelar hep dosyadaki gibi gelsin */
function mergeDetailPositionsFromFile(
  fromFirebase: Record<string, { x: number; y: number }>
): Record<string, { x: number; y: number }> {
  const out = { ...fromFirebase }
  for (const key of Object.keys(initialPositionsFromFile)) {
    if (key.startsWith('detail-')) out[key] = initialPositionsFromFile[key]
  }
  return out
}

// Production'da ilk state boş: Firebase cevabı gelene kadar org.json gösterilmez (gizli sekme / farklı cihaz doğru veriyi görsün)
const emptyOrgData: OrgData = { management: [], executives: [], mainCoordinators: [], coordinators: [] }

export function OrgDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<OrgData>(() =>
    getUseLocalOnly() ? initialData : emptyOrgData
  )
  const [projects, setProjects] = useState<Project[]>([])
  const [activeProjectId, setActiveProjectId] = useState<string>('main')
  const [isLocked, setIsLocked] = useState<boolean>(false)
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({})
  const [positionsSnapshotReceived, setPositionsSnapshotReceived] = useState<boolean>(false)
  const [savedViewport, setSavedViewport] = useState<{ x: number; y: number; zoom: number } | null>(null)
  const [customConnections, setCustomConnections] = useState<Array<{ source: string; target: string; sourceHandle?: string; targetHandle?: string }>>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [expandedCoordinatorId, setExpandedCoordinatorIdState] = useState<string | null>(null)

  // Generate unique ID - counter ile daha unique hale getirildi
  const idCounterRef = useRef(0)
  const generateId = useCallback(() => {
    idCounterRef.current++
    const timestamp = Date.now()
    const random = Math.random().toString(36).substr(2, 9)
    const counter = idCounterRef.current.toString(36)
    return `id-${timestamp}-${counter}-${random}`
  }, [])

  // Firebase'den verileri dinle - gerçek zamanlı senkronizasyon
  useEffect(() => {
    if (USE_LOCAL_ONLY) {
      setIsLoading(false)
      setProjects([])
      setActiveProjectId('main')
      setIsLocked(false)
      return
    }
    setIsLoading(true)

    // Projeleri dinle
    const projectsRef = ref(database, 'projects')
    const unsubProjects = onValue(projectsRef, (snapshot) => {
      const val = snapshot.val()
      if (val) {
        const projectList: Project[] = Object.entries(val).map(([id, p]) => ({
          id,
          ...(p as Omit<Project, 'id'>)
        }))
        setProjects(projectList)

        // Eğer main proje yoksa oluştur
        if (!projectList.find(p => p.id === 'main')) {
          const mainProject: Project = { id: 'main', name: 'Ana Şema', createdAt: Date.now(), isMain: true }
          set(ref(database, 'projects/main'), mainProject)
        }
      } else {
        // İlk kez açılıyorsa varsayılan projeyi oluştur
        const mainProject: Project = { id: 'main', name: 'Ana Şema', createdAt: Date.now(), isMain: true }
        set(ref(database, 'projects/main'), mainProject)
        setProjects([mainProject])
      }
    })

    // Aktif proje ID'sini dinle
    const activeRef = ref(database, 'settings/activeProjectId')
    const unsubActive = onValue(activeRef, (snapshot) => {
      const val = snapshot.val()
      if (val) {
        setActiveProjectId(val)
      } else {
        setActiveProjectId('main')
      }
    })

    // Kilit durumunu dinle
    const lockedRef = ref(database, 'settings/locked')
    const unsubLocked = onValue(lockedRef, (snapshot) => {
      setIsLocked(snapshot.val() === true)
    })

    // Viewport (pan/zoom) dinle - herkes aynı görüntüyü görsün
    const viewportRef = ref(database, 'settings/viewport')
    const unsubViewport = onValue(viewportRef, (snapshot) => {
      const v = snapshot.val()
      if (v && typeof v.x === 'number' && typeof v.y === 'number' && typeof v.zoom === 'number') {
        setSavedViewport({ x: v.x, y: v.y, zoom: v.zoom })
      }
    })

    // Açık birim (alt açılıp kapanan koordinatör) - herkes aynı açık birimi görsün
    const expandedRef = ref(database, 'settings/expandedCoordinatorId')
    const unsubExpanded = onValue(expandedRef, (snapshot) => {
      const val = snapshot.val()
      setExpandedCoordinatorIdState(val === null || typeof val === 'string' ? val : null)
    })

    return () => {
      unsubProjects()
      unsubActive()
      unsubLocked()
      unsubViewport()
      unsubExpanded()
    }
  }, [])

  // Aktif projenin verilerini dinle
  useEffect(() => {
    // Timeout: Eğer 5 saniye içinde yüklenmezse loading'i kapat ve localStorage'dan yükle
    const loadingTimeout = setTimeout(() => {
      console.warn('⚠️ Yükleme timeout...')
      const hostname = typeof window !== 'undefined' ? window.location.hostname : ''
      const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1'
      
      if (isLocalhost) {
        try {
          const projectId = activeProjectId || 'main'
          const savedData = localStorage.getItem(`orgData_${projectId}`)
          if (savedData) {
            const parsedData = JSON.parse(savedData)
            const cleanedData = cleanDuplicateIds(parsedData)
            setData(cleanedData)
            console.log('✅ localStorage\'dan veri yüklendi (timeout)')
          } else {
            setData(cleanDuplicateIds(initialData))
            console.log('✅ Initial data yüklendi (timeout)')
          }
          const savedPositions = localStorage.getItem(`orgPositions_${projectId}`)
          if (savedPositions) setPositions(JSON.parse(savedPositions))
        } catch (error) {
          console.error('localStorage yükleme hatası (timeout):', error)
          setData(cleanDuplicateIds(initialData))
        }
      } else {
        // Production: timeout - varsayılan şema; pozisyonları get() ile çek (Kaydet ile kaydedilen yerler görünsün)
        setData(cleanDuplicateIds(initialData))
        get(ref(database, `positions/${activeProjectId}`)).then((posSnap) => {
          const posVal = posSnap.val()
          if (posVal && Object.keys(posVal).length > 0) {
            const sanitized = sanitizePositions(posVal)
            const merged = mergeDetailPositionsFromFile(Object.keys(sanitized).length > 0 ? sanitized : posVal)
            setPositions(merged)
            console.log('📥 [PRODUCTION] Pozisyonlar (timeout path) yüklendi:', Object.keys(merged).length)
          } else if (Object.keys(initialPositionsFromFile).length > 0) {
            setPositions(sanitizePositions(initialPositionsFromFile))
            console.log('📥 [PRODUCTION] Pozisyonlar org.json\'dan (alt birimler dahil):', Object.keys(initialPositionsFromFile).length)
          }
          setPositionsSnapshotReceived(true)
        }).catch(() => setPositionsSnapshotReceived(true))
        console.log('✅ Timeout - varsayılan şema (pozisyonlar Firebase\'den veya org.json\'dan)')
      }
      
      setIsLoading(false)
    }, 2000)
    
    if (USE_LOCAL_ONLY) {
      // localStorage'dan verileri yükle (activeProjectId'ye göre)
      try {
        const projectId = activeProjectId || 'main'
        const savedData = localStorage.getItem(`orgData_${projectId}`)
        const savedPositions = localStorage.getItem(`orgPositions_${projectId}`)
        const savedConnections = localStorage.getItem(`orgConnections_${projectId}`)
        const savedLocked = localStorage.getItem('orgLocked')

        if (savedData) {
          const parsedData = JSON.parse(savedData)
          // Duplicate ID'leri temizle
          const cleanedData = cleanDuplicateIds(parsedData)
          // Eğer temizleme yapıldıysa localStorage'a kaydet
          if (cleanedData !== parsedData) {
            localStorage.setItem(`orgData_${projectId}`, JSON.stringify(cleanedData))
          }
          setData(cleanedData)
          } else {
            // İlk yüklemede veya yeni projede initialData'yı kullan
            if (projectId === 'main') {
              const cleanedInitial = cleanDuplicateIds(initialData)
              localStorage.setItem(`orgData_${projectId}`, JSON.stringify(cleanedInitial))
              setData(cleanedInitial)
            } else {
              // Yeni proje için boş veri
              const emptyData: OrgData = {
                management: [],
                executives: [],
                mainCoordinators: [],
                coordinators: []
              }
              localStorage.setItem(`orgData_${projectId}`, JSON.stringify(emptyData))
              setData(cleanDuplicateIds(emptyData))
            }
          }

        if (savedPositions) {
          setPositions(JSON.parse(savedPositions))
        } else {
          setPositions({})
        }
        setPositionsSnapshotReceived(true)

        if (savedConnections) {
          setCustomConnections(JSON.parse(savedConnections))
        } else {
          setCustomConnections([])
        }

        if (savedLocked !== null) {
          setIsLocked(savedLocked === 'true')
        }
      } catch (error) {
        console.error('localStorage yükleme hatası:', error)
        setData(initialData)
      }

      clearTimeout(loadingTimeout)
      setIsLoading(false)
      return
    }
    
    if (!activeProjectId) {
      clearTimeout(loadingTimeout)
      setIsLoading(false)
      setPositionsSnapshotReceived(true)
      return
    }

    // Proje değiştiğinde pozisyon snapshot'ı bekleyeceğiz (kayma olmasın)
    setPositionsSnapshotReceived(false)

    // Org data dinle - Production'da Firebase'den otomatik yükle (cleanDuplicateIds fonksiyonu component seviyesinde tanımlı)
    const orgDataRef = ref(database, `orgData/${activeProjectId}`)
    console.log('🔍 [PRODUCTION] Firebase\'den veri dinleniyor:', `orgData/${activeProjectId}`)
    const unsubData = onValue(orgDataRef, (snapshot) => {
      const val = snapshot.val()
      console.log('📦 [PRODUCTION] Firebase snapshot alındı:', {
        exists: snapshot.exists(),
        hasValue: !!val,
        coordinatorsType: val?.coordinators ? typeof val.coordinators : 'undefined',
        coordinatorsIsArray: Array.isArray(val?.coordinators),
        coordinatorsLength: val?.coordinators?.length,
        coordinatorsKeys: val?.coordinators ? Object.keys(val.coordinators) : []
      })
      
      if (val) {
        // Veri yapısını normalize et - coordinators array veya object olabilir
        let normalizedVal = { ...val }
        
        // Eğer coordinators object ise array'e çevir
        if (val.coordinators && !Array.isArray(val.coordinators) && typeof val.coordinators === 'object') {
          console.log('🔄 Coordinators object formatında, array\'e çevriliyor...')
          normalizedVal.coordinators = Object.values(val.coordinators)
        }
        
        // Coordinators array'i yoksa boş array olarak ayarla
        if (!normalizedVal.coordinators) {
          normalizedVal.coordinators = []
        }
        
        // Diğer array'ler için de aynı kontrolü yap
        if (!normalizedVal.management) normalizedVal.management = []
        if (!normalizedVal.executives) normalizedVal.executives = []
        if (!normalizedVal.mainCoordinators) normalizedVal.mainCoordinators = []
        
        // Executives array'i object ise array'e çevir
        if (normalizedVal.executives && !Array.isArray(normalizedVal.executives) && typeof normalizedVal.executives === 'object') {
          console.log('🔄 Executives object formatında, array\'e çevriliyor...')
          normalizedVal.executives = Object.values(normalizedVal.executives)
        }
        
        console.log('✅✅✅ [PRODUCTION] Firebase\'den veri yüklendi! ✅✅✅')
        console.log('  - Project ID:', activeProjectId)
        console.log('  - Management:', normalizedVal.management?.length || 0)
        console.log('  - Executives:', normalizedVal.executives?.length || 0)
        if (normalizedVal.executives && normalizedVal.executives.length > 0) {
          normalizedVal.executives.forEach((exec: any, idx: number) => {
            console.log(`    ${idx + 1}. ${exec.name || exec.id || 'İsimsiz'}`)
          })
        }
        console.log('  - Main Coordinators:', normalizedVal.mainCoordinators?.length || 0)
        console.log('  - Coordinators:', normalizedVal.coordinators?.length || 0)
        
        // Duplicate ID'leri temizle
        const cleanedVal = cleanDuplicateIds(normalizedVal)
        
        // Eğer temizleme yapıldıysa Firebase'e kaydet
        if (JSON.stringify(cleanedVal) !== JSON.stringify(normalizedVal)) {
          set(ref(database, `orgData/${activeProjectId}`), cleanedVal).then(() => {
            console.log('✅ Duplicate ID\'ler temizlendi ve Firebase\'e kaydedildi')
          })
        }
        
        // Detaylı log
        if (cleanedVal.coordinators && cleanedVal.coordinators.length > 0) {
          cleanedVal.coordinators.forEach((coord: any, idx: number) => {
            console.log(`    ${idx + 1}. ${coord.title || coord.id || 'İsimsiz'}`)
            if (coord.deputies && coord.deputies.length > 0) {
              console.log(`       - Deputies: ${coord.deputies.length}`)
            }
            if (coord.subUnits && coord.subUnits.length > 0) {
              console.log(`       - SubUnits: ${coord.subUnits.length}`)
            }
          })
        } else {
          console.log('  ⚠️ Coordinators array boş veya yok')
        }
        
        // State'i güncelle - sadece gerçekten değişiklik varsa
        setData(prev => {
          // JSON karşılaştırması yaparak gereksiz güncellemeleri önle
          const prevStr = JSON.stringify(prev)
          const newStr = JSON.stringify(cleanedVal)
          if (prevStr === newStr) {
            console.log('  ℹ️ Veri değişmedi, state güncellenmedi')
            return prev
          }
          console.log('  🔄 Veri değişti, state güncelleniyor...')
          
          // Pozisyonları kontrol et ve executives array'indeki position değerlerini güncelle
          // positions state'ini kullan (useState hook'undan gelen current value)
          // NOT: positions henüz yüklenmemiş olabilir, bu durumda useEffect çalışacak
          if (Object.keys(positions).length > 0) {
            let hasPositionChanges = false
            const updatedExecutives = cleanedVal.executives.map((exec: Executive) => {
              if (positions[exec.id]) {
                const savedPosition = positions[exec.id]
                if (exec.position.x !== savedPosition.x || exec.position.y !== savedPosition.y) {
                  hasPositionChanges = true
                  console.log(`  📍 Executive pozisyonu orgData'da güncelleniyor: ${exec.id} -> (${savedPosition.x}, ${savedPosition.y})`)
                  return { ...exec, position: savedPosition }
                }
              }
              return exec
            })
            
            const updatedManagement = cleanedVal.management.map((mgmt: Management) => {
              if (positions[mgmt.id]) {
                const savedPosition = positions[mgmt.id]
                if (mgmt.position.x !== savedPosition.x || mgmt.position.y !== savedPosition.y) {
                  hasPositionChanges = true
                  return { ...mgmt, position: savedPosition }
                }
              }
              return mgmt
            })
            
            const updatedMainCoordinators = cleanedVal.mainCoordinators.map((mc: MainCoordinator) => {
              if (positions[mc.id]) {
                const savedPosition = positions[mc.id]
                if (mc.position.x !== savedPosition.x || mc.position.y !== savedPosition.y) {
                  hasPositionChanges = true
                  return { ...mc, position: savedPosition }
                }
              }
              return mc
            })
            
            const updatedCoordinators = cleanedVal.coordinators.map((coord: Coordinator) => {
              if (positions[coord.id]) {
                const savedPosition = positions[coord.id]
                if (coord.position.x !== savedPosition.x || coord.position.y !== savedPosition.y) {
                  hasPositionChanges = true
                  return { ...coord, position: savedPosition }
                }
              }
              return coord
            })
            
            if (hasPositionChanges) {
              // Executives array'indeki pozisyonları Firebase'deki orgData'ya kaydet
              const updatedData = {
                ...cleanedVal,
                executives: updatedExecutives,
                management: updatedManagement,
                mainCoordinators: updatedMainCoordinators,
                coordinators: updatedCoordinators
              }
              
              // Firebase'deki orgData'ya kaydet (sonsuz döngüyü önlemek için setTimeout kullan)
              if (activeProjectId && !USE_LOCAL_ONLY) {
                setTimeout(() => {
                  set(ref(database, `orgData/${activeProjectId}`), updatedData)
                    .then(() => {
                      console.log('✅ Executives array pozisyonları orgData\'ya kaydedildi (orgData yükleme)')
                    })
                    .catch((error) => {
                      console.error('❌ Executives array pozisyon kaydetme hatası:', error)
                    })
                }, 100)
              }
              
              return updatedData
            }
          }
          
          return cleanedVal
        })
        
        // Küre Koordinatörlüğü yoksa otomatik ekle
        const kureExists = cleanedVal.executives?.some((exec: any) => 
          exec.id === 'kure' || exec.name?.includes('Küre') || exec.name?.includes('KÜRE')
        )
        
        if (!kureExists) {
          console.log('➕ Küre Koordinatörlüğü bulunamadı, otomatik ekleniyor...')
          const kureFromInitial = initialData.executives.find(e => e.id === 'kure')
          if (kureFromInitial) {
            const updatedExecutives = [...(cleanedVal.executives || []), kureFromInitial]
            const updatedData = {
              ...cleanedVal,
              executives: updatedExecutives
            }
            // Firebase'e kaydet
            set(ref(database, `orgData/${activeProjectId}`), updatedData)
              .then(() => {
                console.log('✅✅✅ Küre Koordinatörlüğü otomatik olarak Firebase\'e eklendi! ✅✅✅')
                setData(updatedData)
              })
              .catch((error) => {
                console.error('❌ Küre ekleme hatası:', error)
              })
          }
        }
      } else {
        // Firebase'de veri yoksa varsayılan şema; POZİSYONLARI hemen Firebase'den çek (Kaydet ile kaydedilen yerler aynen görünsün)
        console.log('⚠️ [PRODUCTION] Firebase\'de veri yok - varsayılan şema gösteriliyor.')
        setData(cleanDuplicateIds(initialData))
        get(ref(database, `positions/${activeProjectId}`)).then((posSnap) => {
          const posVal = posSnap.val()
          if (posVal && Object.keys(posVal).length > 0) {
            const sanitized = sanitizePositions(posVal)
            const merged = mergeDetailPositionsFromFile(Object.keys(sanitized).length > 0 ? sanitized : posVal)
            setPositions(merged)
            console.log('📥 [PRODUCTION] Pozisyonlar (veri yok path) yüklendi:', Object.keys(merged).length)
          } else if (Object.keys(initialPositionsFromFile).length > 0) {
            setPositions(sanitizePositions(initialPositionsFromFile))
            console.log('📥 [PRODUCTION] Pozisyonlar org.json\'dan (veri yok path):', Object.keys(initialPositionsFromFile).length)
          }
          setPositionsSnapshotReceived(true)
        }).catch(() => setPositionsSnapshotReceived(true))
      }
      clearTimeout(loadingTimeout)
      setIsLoading(false)
    }, (error) => {
      console.error('❌❌❌ [PRODUCTION] Firebase veri okuma hatası:', error)
      clearTimeout(loadingTimeout)
      
      const hostname = typeof window !== 'undefined' ? window.location.hostname : ''
      const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1'
      
      if (isLocalhost) {
        console.log('🔄 Lokalde Firebase hatası - localStorage\'dan yükleniyor...')
        try {
          const projectId = activeProjectId || 'main'
          const savedData = localStorage.getItem(`orgData_${projectId}`)
          if (savedData) {
            const parsedData = JSON.parse(savedData)
            setData(cleanDuplicateIds(parsedData))
          } else {
            setData(cleanDuplicateIds(initialData))
          }
          const savedPositions = localStorage.getItem(`orgPositions_${projectId}`)
          if (savedPositions) setPositions(JSON.parse(savedPositions))
        } catch (localError) {
          console.error('localStorage yükleme hatası:', localError)
          setData(cleanDuplicateIds(initialData))
        }
      } else {
        // Production: Firebase hata verirse varsayılan şema; POZİSYONLARI get() ile çek (gizli sekme/başkası doğru görsün)
        console.log('🔄 Production Firebase hatası - varsayılan şema gösteriliyor.')
        setData(cleanDuplicateIds(initialData))
get(ref(database, `positions/${activeProjectId}`)).then((posSnap) => {
          const posVal = posSnap.val()
          if (posVal && Object.keys(posVal).length > 0) {
            const sanitized = sanitizePositions(posVal)
            const merged = mergeDetailPositionsFromFile(Object.keys(sanitized).length > 0 ? sanitized : posVal)
            setPositions(merged)
            console.log('📥 [PRODUCTION] Pozisyonlar (hata path) yüklendi:', Object.keys(merged).length)
          } else if (Object.keys(initialPositionsFromFile).length > 0) {
            setPositions(sanitizePositions(initialPositionsFromFile))
            console.log('📥 [PRODUCTION] Pozisyonlar org.json\'dan (hata path):', Object.keys(initialPositionsFromFile).length)
          }
          setPositionsSnapshotReceived(true)
        }).catch(() => setPositionsSnapshotReceived(true))
      }

      setIsLoading(false)
    })
    
    // Pozisyonları dinle - Production'da Firebase'den otomatik yükle (GERÇEK ZAMANLI)
    const posRef = ref(database, `positions/${activeProjectId}`)
    console.log('🔍 [PRODUCTION] Pozisyonlar dinleniyor (gerçek zamanlı):', `positions/${activeProjectId}`)
    const unsubPos = onValue(posRef, (snapshot) => {
      const val = snapshot.val()
      if (val && Object.keys(val).length > 0) {
        setPositionsSnapshotReceived(true)
        const valToUse = sanitizePositions(val)
        const finalVal = Object.keys(valToUse).length > 0 ? valToUse : val
        const mergedVal = mergeDetailPositionsFromFile(finalVal)
        console.log('📥 [PRODUCTION] Pozisyonlar güncellendi (Firebase + org.json alt birimler):', Object.keys(mergedVal).length, 'node')
        setPositions(prev => {
          const prevStr = JSON.stringify(prev)
          const newStr = JSON.stringify(mergedVal)
          if (prevStr === newStr) {
            console.log('  ℹ️ Pozisyonlar değişmedi, state güncellenmedi')
            return prev
          }
          console.log('  🔄 Pozisyonlar değişti, state güncelleniyor...')
          
          // Executives array'indeki position değerlerini güncelle
          setData(currentData => {
            let hasChanges = false
            const updatedExecutives = currentData.executives.map(exec => {
              if (mergedVal[exec.id]) {
                const newPosition = mergedVal[exec.id]
                // Sadece pozisyon gerçekten değiştiyse güncelle
                if (exec.position.x !== newPosition.x || exec.position.y !== newPosition.y) {
                  hasChanges = true
                  console.log(`  📍 Executive pozisyonu güncellendi: ${exec.id} -> (${newPosition.x}, ${newPosition.y})`)
                  return { ...exec, position: newPosition }
                }
              }
              return exec
            })
            
            // Management array'indeki position değerlerini de güncelle
            const updatedManagement = currentData.management.map(mgmt => {
              if (mergedVal[mgmt.id]) {
                const newPosition = mergedVal[mgmt.id]
                if (mgmt.position.x !== newPosition.x || mgmt.position.y !== newPosition.y) {
                  hasChanges = true
                  console.log(`  📍 Management pozisyonu güncellendi: ${mgmt.id} -> (${newPosition.x}, ${newPosition.y})`)
                  return { ...mgmt, position: newPosition }
                }
              }
              return mgmt
            })
            
            // MainCoordinators array'indeki position değerlerini de güncelle
            const updatedMainCoordinators = currentData.mainCoordinators.map(mc => {
              if (mergedVal[mc.id]) {
                const newPosition = mergedVal[mc.id]
                if (mc.position.x !== newPosition.x || mc.position.y !== newPosition.y) {
                  hasChanges = true
                  console.log(`  📍 MainCoordinator pozisyonu güncellendi: ${mc.id} -> (${newPosition.x}, ${newPosition.y})`)
                  return { ...mc, position: newPosition }
                }
              }
              return mc
            })
            
            // Coordinators array'indeki position değerlerini de güncelle
            const updatedCoordinators = currentData.coordinators.map(coord => {
              if (mergedVal[coord.id]) {
                const newPosition = mergedVal[coord.id]
                if (coord.position.x !== newPosition.x || coord.position.y !== newPosition.y) {
                  hasChanges = true
                  console.log(`  📍 Coordinator pozisyonu güncellendi: ${coord.id} -> (${newPosition.x}, ${newPosition.y})`)
                  return { ...coord, position: newPosition }
                }
              }
              return coord
            })
            
            if (hasChanges) {
              // Executives array'indeki pozisyonları güncelle (sadece state'te, Firebase'e yazma - sonsuz döngüyü önlemek için)
              // Pozisyonlar zaten positions/${projectId} altında saklanıyor
              const updatedData = {
                ...currentData,
                executives: updatedExecutives,
                management: updatedManagement,
                mainCoordinators: updatedMainCoordinators,
                coordinators: updatedCoordinators
              }
              
              return updatedData
            }
            
            return currentData
          })
          
          return mergedVal
        })
      } else {
        setPositionsSnapshotReceived(true)
        if (Object.keys(initialPositionsFromFile).length > 0) {
          setPositions(sanitizePositions(initialPositionsFromFile))
          console.log('📥 [PRODUCTION] Firebase boş, pozisyonlar org.json\'dan (alt birimler dahil):', Object.keys(initialPositionsFromFile).length)
        } else {
          setPositions(prev => {
            if (Object.keys(prev).length === 0) return prev
            console.log('📥 [PRODUCTION] Pozisyonlar temizlendi (Firebase\'den)')
            return {}
          })
        }
      }
    })

    // Bağlantıları dinle - Production'da Firebase'den otomatik yükle (GERÇEK ZAMANLI)
    const connRef = ref(database, `connections/${activeProjectId}`)
    console.log('🔍 [PRODUCTION] Bağlantılar dinleniyor (gerçek zamanlı):', `connections/${activeProjectId}`)
    const unsubConn = onValue(connRef, (snapshot) => {
      const val = snapshot.val()
      if (val) {
        // Firebase'de array veya object olarak saklanmış olabilir - normalize et
        let connectionsArray = []
        if (Array.isArray(val)) {
          connectionsArray = val
        } else if (typeof val === 'object') {
          // Object ise array'e çevir
          connectionsArray = Object.values(val)
        }
        console.log('📥 [PRODUCTION] Bağlantılar güncellendi:', connectionsArray.length, 'bağlantı')
        console.log('  - Format:', Array.isArray(val) ? 'Array' : 'Object (normalized to array)')
        setCustomConnections(connectionsArray)
      } else {
        console.log('⚠️ [PRODUCTION] Firebase\'de bağlantı yok, boş array ayarlanıyor')
        setCustomConnections([])
      }
    })

    return () => {
      clearTimeout(loadingTimeout)
      unsubData()
      unsubPos()
      unsubConn()
    }
  }, [activeProjectId]) // activeProjectId değiştiğinde yeniden yükle (cleanDuplicateIds component dışında tanımlı, stable referans)

  // Pozisyonlar yüklendiğinde veya değiştiğinde, executives array'indeki position değerlerini güncelle
  // Bu sayede sayfa yenilendiğinde pozisyonlar korunur
  useEffect(() => {
    if (Object.keys(positions).length === 0) {
      // Pozisyonlar henüz yüklenmedi
      return
    }
    
    // Executives array'indeki position değerlerini güncelle
    setData(currentData => {
      let hasChanges = false
      const updatedExecutives = currentData.executives.map(exec => {
        if (positions[exec.id]) {
          const savedPosition = positions[exec.id]
          if (exec.position.x !== savedPosition.x || exec.position.y !== savedPosition.y) {
            hasChanges = true
            console.log(`  📍 Executive pozisyonu güncelleniyor (useEffect): ${exec.id} -> (${savedPosition.x}, ${savedPosition.y})`)
            return { ...exec, position: savedPosition }
          }
        }
        return exec
      })
      
      const updatedManagement = currentData.management.map(mgmt => {
        if (positions[mgmt.id]) {
          const savedPosition = positions[mgmt.id]
          if (mgmt.position.x !== savedPosition.x || mgmt.position.y !== savedPosition.y) {
            hasChanges = true
            return { ...mgmt, position: savedPosition }
          }
        }
        return mgmt
      })
      
      const updatedMainCoordinators = currentData.mainCoordinators.map(mc => {
        if (positions[mc.id]) {
          const savedPosition = positions[mc.id]
          if (mc.position.x !== savedPosition.x || mc.position.y !== savedPosition.y) {
            hasChanges = true
            return { ...mc, position: savedPosition }
          }
        }
        return mc
      })
      
      const updatedCoordinators = currentData.coordinators.map(coord => {
        if (positions[coord.id]) {
          const savedPosition = positions[coord.id]
          if (coord.position.x !== savedPosition.x || coord.position.y !== savedPosition.y) {
            hasChanges = true
            return { ...coord, position: savedPosition }
          }
        }
        return coord
      })
      
      if (hasChanges) {
        const updatedData = {
          ...currentData,
          executives: updatedExecutives,
          management: updatedManagement,
          mainCoordinators: updatedMainCoordinators,
          coordinators: updatedCoordinators
        }
        
        // Firebase'deki orgData'ya kaydet (sonsuz döngüyü önlemek için sadece pozisyonlar değiştiğinde)
        if (activeProjectId && !USE_LOCAL_ONLY) {
          // Sadece bir kez kaydet, sonsuz döngüyü önlemek için
          const saveKey = `position_sync_${activeProjectId}_${JSON.stringify(positions)}`
          const lastSaveKey = localStorage.getItem('last_position_save_key')
          if (lastSaveKey !== saveKey) {
            localStorage.setItem('last_position_save_key', saveKey)
            setTimeout(() => {
              set(ref(database, `orgData/${activeProjectId}`), updatedData)
                .then(() => {
                  console.log('✅ Executives array pozisyonları orgData\'ya kaydedildi (useEffect)')
                })
                .catch((error) => {
                  console.error('❌ Executives array pozisyon kaydetme hatası:', error)
                })
            }, 500)
          }
        }
        
        return updatedData
      }
      
      return currentData
    })
  }, [positions, activeProjectId]) // positions veya activeProjectId değiştiğinde çalış

  // Firebase'e göndermeden önce undefined değerleri temizle
  const removeUndefined = (obj: any): any => {
    if (obj === null || obj === undefined) {
      return null
    }
    if (Array.isArray(obj)) {
      return obj.map(item => removeUndefined(item)).filter(item => item !== null && item !== undefined)
    }
    if (typeof obj === 'object') {
      const cleaned: any = {}
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          const value = obj[key]
          if (value !== undefined) {
            cleaned[key] = removeUndefined(value)
          }
        }
      }
      return cleaned
    }
    return obj
  }

  // Firebase'e veri kaydet (veya localStorage)
  const saveToFirebase = useCallback((newData: OrgData) => {
    try {
      if (USE_LOCAL_ONLY) {
        setData(newData)
        try {
          const projectId = activeProjectId || 'main'
          localStorage.setItem(`orgData_${projectId}`, JSON.stringify(newData))
          console.log('💾 [LOCAL] Veri localStorage\'a kaydedildi')
        } catch (error) {
          console.error('localStorage kaydetme hatası:', error)
          throw error
        }
        // Lokalden de Firebase'e yaz ki canlıdaki herkes görsün
        const projectId = activeProjectId || 'main'
        if (projectId) {
          const cleaned = removeUndefined(newData) as OrgData
          set(ref(database, `orgData/${projectId}`), cleaned).catch((e) => console.warn('Firebase orgData yazılamadı:', e))
        }
        return
      }
      if (activeProjectId) {
        // ÖNEMLİ: State'i önce güncelle (UI responsive olsun)
        setData(newData)
        
        // Firebase'e göndermeden önce undefined değerleri temizle
        const cleanedData = removeUndefined(newData) as OrgData
        
        console.log('🔥 [PRODUCTION] Firebase\'e kaydediliyor (GERÇEK ZAMANLI SENKRONİZASYON)...')
        console.log('  - Project ID:', activeProjectId)
        console.log('  - Management:', cleanedData.management?.length || 0)
        console.log('  - Executives:', cleanedData.executives?.length || 0)
        console.log('  - Coordinators:', cleanedData.coordinators?.length || 0)
        console.log('  - Main Coordinators:', cleanedData.mainCoordinators?.length || 0)
        console.log('  - ⚡ Tüm kullanıcılar bu değişiklikleri anında görecek!')
        
        // Firebase'e yaz - başarılı olmasını bekle (temizlenmiş veri ile)
        set(ref(database, `orgData/${activeProjectId}`), cleanedData)
          .then(() => {
            console.log('✅✅✅ [PRODUCTION] Firebase\'e başarıyla kaydedildi! ✅✅✅')
            console.log('  - Executives:', cleanedData.executives?.map(e => e.name).join(', ') || 'Yok')
            console.log('  - Coordinators:', cleanedData.coordinators?.length || 0, 'adet')
            console.log('  - 🌐 Gerçek zamanlı senkronizasyon aktif - tüm kullanıcılar güncel veriyi görecek')
          })
          .catch((error) => {
            console.error('❌❌❌ Firebase kaydetme hatası:', error)
            console.error('Hata detayları:', {
              projectId: activeProjectId,
              error: error.message || String(error),
              code: error.code || undefined
            })
            // Hata durumunda tekrar dene (retry logic) - temizlenmiş veri ile
            console.log('🔄 Firebase\'e tekrar yazma denemesi yapılıyor...')
            set(ref(database, `orgData/${activeProjectId}`), cleanedData)
              .then(() => {
                console.log('✅ Firebase\'e ikinci denemede başarıyla kaydedildi!')
              })
              .catch((retryError) => {
                console.error('❌ Firebase\'e ikinci denemede de hata:', retryError)
                // State zaten güncellendi, kullanıcı değişiklikleri görebilir
                // Firebase bağlantısı düzelince listener otomatik senkronize edecek
              })
          })
      }
    } catch (error) {
      console.error('❌ saveToFirebase genel hatası:', error)
      // Hata olsa bile state'i güncelle (offline mode için)
      setData(newData)
    }
  }, [activeProjectId])

  // Pozisyonları kaydet (gerçek zamanlı Firebase senkronizasyonu)
  const updatePositions = useCallback((newPositions: Record<string, { x: number; y: number }>) => {
    if (USE_LOCAL_ONLY) {
      setPositions(newPositions)
      // localStorage'a kaydet (activeProjectId'ye göre)
      try {
        const projectId = activeProjectId || 'main'
        localStorage.setItem(`orgPositions_${projectId}`, JSON.stringify(newPositions))
        console.log('💾 [LOCAL] Pozisyonlar localStorage\'a kaydedildi:', Object.keys(newPositions).length, 'node')
      } catch (error) {
        console.error('localStorage pozisyon kaydetme hatası:', error)
      }
      
      // Executives array'indeki position değerlerini de güncelle (localStorage için)
      setData(currentData => {
        let hasChanges = false
        const updatedExecutives = currentData.executives.map(exec => {
          if (newPositions[exec.id]) {
            const newPosition = newPositions[exec.id]
            if (exec.position.x !== newPosition.x || exec.position.y !== newPosition.y) {
              hasChanges = true
              return { ...exec, position: newPosition }
            }
          }
          return exec
        })
        
        const updatedManagement = currentData.management.map(mgmt => {
          if (newPositions[mgmt.id]) {
            const newPosition = newPositions[mgmt.id]
            if (mgmt.position.x !== newPosition.x || mgmt.position.y !== newPosition.y) {
              hasChanges = true
              return { ...mgmt, position: newPosition }
            }
          }
          return mgmt
        })
        
        const updatedMainCoordinators = currentData.mainCoordinators.map(mc => {
          if (newPositions[mc.id]) {
            const newPosition = newPositions[mc.id]
            if (mc.position.x !== newPosition.x || mc.position.y !== newPosition.y) {
              hasChanges = true
              return { ...mc, position: newPosition }
            }
          }
          return mc
        })
        
        const updatedCoordinators = currentData.coordinators.map(coord => {
          if (newPositions[coord.id]) {
            const newPosition = newPositions[coord.id]
            if (coord.position.x !== newPosition.x || coord.position.y !== newPosition.y) {
              hasChanges = true
              return { ...coord, position: newPosition }
            }
          }
          return coord
        })
        
        if (hasChanges) {
          return {
            ...currentData,
            executives: updatedExecutives,
            management: updatedManagement,
            mainCoordinators: updatedMainCoordinators,
            coordinators: updatedCoordinators
          }
        }
        
        return currentData
      })
      
      // Lokalden de Firebase'e yaz ki canlıdaki herkes görsün
      const projectId = activeProjectId || 'main'
      if (projectId) {
        set(ref(database, `positions/${projectId}`), newPositions).catch((e) => console.warn('Firebase positions yazılamadı:', e))
      }
      return
    }
    if (activeProjectId) {
      // ÖNEMLİ: State'i önce güncelle (UI responsive olsun)
      setPositions(newPositions)
      
      console.log('💾 [PRODUCTION] Pozisyonlar Firebase\'e kaydediliyor (GERÇEK ZAMANLI)...')
      console.log('  - Project ID:', activeProjectId)
      console.log('  - Node sayısı:', Object.keys(newPositions).length)
      console.log('  - Node ID\'leri:', Object.keys(newPositions).join(', '))
      
      // Executives array'indeki position değerlerini de güncelle
      setData(currentData => {
        let hasChanges = false
        const updatedExecutives = currentData.executives.map(exec => {
          if (newPositions[exec.id]) {
            const newPosition = newPositions[exec.id]
            if (exec.position.x !== newPosition.x || exec.position.y !== newPosition.y) {
              hasChanges = true
              console.log(`  📍 Executive pozisyonu güncelleniyor: ${exec.id} -> (${newPosition.x}, ${newPosition.y})`)
              return { ...exec, position: newPosition }
            }
          }
          return exec
        })
        
        const updatedManagement = currentData.management.map(mgmt => {
          if (newPositions[mgmt.id]) {
            const newPosition = newPositions[mgmt.id]
            if (mgmt.position.x !== newPosition.x || mgmt.position.y !== newPosition.y) {
              hasChanges = true
              return { ...mgmt, position: newPosition }
            }
          }
          return mgmt
        })
        
        const updatedMainCoordinators = currentData.mainCoordinators.map(mc => {
          if (newPositions[mc.id]) {
            const newPosition = newPositions[mc.id]
            if (mc.position.x !== newPosition.x || mc.position.y !== newPosition.y) {
              hasChanges = true
              return { ...mc, position: newPosition }
            }
          }
          return mc
        })
        
        const updatedCoordinators = currentData.coordinators.map(coord => {
          if (newPositions[coord.id]) {
            const newPosition = newPositions[coord.id]
            if (coord.position.x !== newPosition.x || coord.position.y !== newPosition.y) {
              hasChanges = true
              return { ...coord, position: newPosition }
            }
          }
          return coord
        })
        
        if (hasChanges) {
          const updatedData = {
            ...currentData,
            executives: updatedExecutives,
            management: updatedManagement,
            mainCoordinators: updatedMainCoordinators,
            coordinators: updatedCoordinators
          }
          
          // Executives array'indeki pozisyonları Firebase'deki orgData'ya da kaydet
          // ÖNEMLİ: saveToFirebase kullanmak yerine direkt set kullanıyoruz çünkü
          // saveToFirebase setData çağırıyor ve bu sonsuz döngüye neden olabilir
          if (activeProjectId && !USE_LOCAL_ONLY) {
            set(ref(database, `orgData/${activeProjectId}`), updatedData)
              .then(() => {
                console.log('✅✅✅ Executives array pozisyonları orgData\'ya kaydedildi (updatePositions)')
                console.log('  - Güncellenen executives:', updatedExecutives.filter(e => newPositions[e.id]).map(e => e.id).join(', '))
              })
              .catch((error) => {
                console.error('❌ Executives array pozisyon kaydetme hatası:', error)
                // Hata durumunda tekrar dene
                setTimeout(() => {
                  set(ref(database, `orgData/${activeProjectId}`), updatedData)
                    .then(() => {
                      console.log('✅ Executives array pozisyonları ikinci denemede kaydedildi')
                    })
                    .catch((retryError) => {
                      console.error('❌ Executives array pozisyon kaydetme hatası (ikinci deneme):', retryError)
                    })
                }, 500)
              })
          }
          
          return updatedData
        }
        
        return currentData
      })
      
      // localStorage yedeği: yenilemede hemen okunabilsin (kayma olmasın)
      try {
        localStorage.setItem(`orgPositions_${activeProjectId}`, JSON.stringify(newPositions))
      } catch (e) { /* ignore */ }

      // Firebase'e yaz - başarılı olmasını bekle
      set(ref(database, `positions/${activeProjectId}`), newPositions)
        .then(() => {
          console.log('✅✅✅ [PRODUCTION] Pozisyonlar Firebase\'e kaydedildi! ✅✅✅')
          console.log('  - 🌐 Tüm kullanıcılar bu pozisyonları anında görecek')
        })
        .catch((error) => {
          console.error('❌❌❌ Firebase pozisyon kaydetme hatası:', error)
          console.error('Hata detayları:', {
            projectId: activeProjectId,
            error: error.message || String(error),
            code: error.code || undefined,
            nodeCount: Object.keys(newPositions).length
          })
          // Hata durumunda tekrar dene (retry logic)
          console.log('🔄 Firebase\'e pozisyonlar tekrar yazma denemesi yapılıyor...')
          set(ref(database, `positions/${activeProjectId}`), newPositions)
            .then(() => {
              console.log('✅ Firebase\'e pozisyonlar ikinci denemede başarıyla kaydedildi!')
            })
            .catch((retryError) => {
              console.error('❌ Firebase\'e pozisyonlar ikinci denemede de hata:', retryError)
              // State zaten güncellendi, kullanıcı değişiklikleri görebilir
              // Firebase bağlantısı düzelince listener otomatik senkronize edecek
            })
        })
    }
  }, [activeProjectId])

  // Bağlantı ekle (edge data ile: waypoints, handles)
  const addConnection = useCallback((connection: { 
    source: string; 
    target: string; 
    sourceHandle?: string; 
    targetHandle?: string;
    waypoints?: Array<{ x: number; y: number }>;
    data?: any;
  }) => {
    const newConnections = [...customConnections, connection]
    if (USE_LOCAL_ONLY) {
      setCustomConnections(newConnections)
      // localStorage'a kaydet (activeProjectId'ye göre)
      try {
        const projectId = activeProjectId || 'main'
        localStorage.setItem(`orgConnections_${projectId}`, JSON.stringify(newConnections))
      } catch (error) {
        console.error('localStorage bağlantı kaydetme hatası:', error)
      }
      return
    }
    if (activeProjectId) {
      set(ref(database, `connections/${activeProjectId}`), newConnections)
    }
  }, [activeProjectId, customConnections])

  // Bağlantı kaldır
  const removeConnection = useCallback((source: string, target: string) => {
    const newConnections = customConnections.filter(c => !(c.source === source && c.target === target))
    if (USE_LOCAL_ONLY) {
      setCustomConnections(newConnections)
      // localStorage'a kaydet (activeProjectId'ye göre)
      try {
        const projectId = activeProjectId || 'main'
        localStorage.setItem(`orgConnections_${projectId}`, JSON.stringify(newConnections))
      } catch (error) {
        console.error('localStorage bağlantı silme hatası:', error)
      }
      return
    }
    if (activeProjectId) {
      set(ref(database, `connections/${activeProjectId}`), newConnections)
    }
  }, [activeProjectId, customConnections])

  // Edge güncelle (waypoints, handles, data)
  const updateConnection = useCallback((source: string, target: string, updates: {
    sourceHandle?: string;
    targetHandle?: string;
    waypoints?: Array<{ x: number; y: number }>;
    data?: any;
  }) => {
    const newConnections = customConnections.map(c => {
      if (c.source === source && c.target === target) {
        return { ...c, ...updates }
      }
      return c
    })
    
    if (USE_LOCAL_ONLY) {
      setCustomConnections(newConnections)
      try {
        const projectId = activeProjectId || 'main'
        localStorage.setItem(`orgConnections_${projectId}`, JSON.stringify(newConnections))
      } catch (error) {
        console.error('localStorage bağlantı güncelleme hatası:', error)
      }
      return
    }
    if (activeProjectId) {
      set(ref(database, `connections/${activeProjectId}`), newConnections)
    }
  }, [activeProjectId, customConnections])

  // Bağlantı listesini Firebase'e yaz (lokalden Kaydet'te herkese yansısın)
  const pushConnectionsToFirebase = useCallback((connections: Array<{ source: string; target: string; sourceHandle?: string; targetHandle?: string; waypoints?: Array<{ x: number; y: number }>; data?: any }>) => {
    const projectId = activeProjectId || 'main'
    if (projectId) {
      set(ref(database, `connections/${projectId}`), connections).catch((e) => console.warn('Firebase connections yazılamadı:', e))
    }
  }, [activeProjectId])

  // Viewport (pan/zoom) Firebase'e yaz - herkes aynı görüntüyü görsün
  const saveViewportToFirebase = useCallback((viewport: { x: number; y: number; zoom: number }) => {
    set(ref(database, 'settings/viewport'), viewport).catch((e) => console.warn('Firebase viewport yazılamadı:', e))
  }, [])

  // Kilit durumunu değiştir
  const setLocked = useCallback((locked: boolean) => {
    setIsLocked(locked)
    
    if (USE_LOCAL_ONLY) {
      try {
        localStorage.setItem('orgLocked', locked.toString())
      } catch (error) {
        console.error('localStorage kilit durumu kaydetme hatası:', error)
      }
      set(ref(database, 'settings/locked'), locked).catch(() => {})
      return
    }
    set(ref(database, 'settings/locked'), locked)
  }, [])

  // Açık birim (alt panel) - Firebase'e yaz, herkes aynı açık birimi görsün
  const setExpandedCoordinatorId = useCallback((id: string | null) => {
    setExpandedCoordinatorIdState(id)
    if (USE_LOCAL_ONLY) {
      try {
        if (id) localStorage.setItem('expandedCoordinator', id)
        else localStorage.removeItem('expandedCoordinator')
      } catch (_) {}
      set(ref(database, 'settings/expandedCoordinatorId'), id).catch(() => {})
      return
    }
    set(ref(database, 'settings/expandedCoordinatorId'), id).catch(() => {})
  }, [])

  // Aktif projeyi değiştir
  const setActiveProject = useCallback((projectId: string) => {
    if (USE_LOCAL_ONLY) {
      setActiveProjectId(projectId)
      return
    }
    set(ref(database, 'settings/activeProjectId'), projectId)
  }, [])

  // Yeni proje oluştur
  const createProject = useCallback((name: string, isMain?: boolean) => {
    if (USE_LOCAL_ONLY) return
    const id = isMain ? 'main' : generateId()
    const project: Project = { id, name, createdAt: Date.now(), isMain }
    set(ref(database, `projects/${id}`), project)
    setActiveProject(id)
  }, [generateId, setActiveProject])

  // Proje sil
  const deleteProject = useCallback((projectId: string) => {
    if (USE_LOCAL_ONLY) return
    if (projectId === 'main') return // Ana şema silinemez
    set(ref(database, `projects/${projectId}`), null)
    set(ref(database, `orgData/${projectId}`), null)
    set(ref(database, `positions/${projectId}`), null)
    set(ref(database, `connections/${projectId}`), null)
    if (activeProjectId === projectId) {
      setActiveProject('main')
    }
  }, [activeProjectId, setActiveProject])

  // Save to Firebase (compatibility)
  const saveData = useCallback(() => {
    saveToFirebase(data)
  }, [data, saveToFirebase])

  // Load from Firebase (compatibility)
  const loadData = useCallback(async () => {
    if (USE_LOCAL_ONLY) {
      console.log('⚠️ localStorage modu aktif, Firebase\'den yükleme yapılamaz')
      return
    }
    
    const projectId = activeProjectId || 'main'
    console.log('📥 Firebase\'den veriler yükleniyor...')
    console.log('  - Project ID:', projectId)
    
    try {
      // Firebase'den verileri çek
      const [dataSnapshot, positionsSnapshot, connectionsSnapshot] = await Promise.all([
        get(ref(database, `orgData/${projectId}`)),
        get(ref(database, `positions/${projectId}`)),
        get(ref(database, `connections/${projectId}`))
      ])
      
      // Verileri yükle
      if (dataSnapshot.exists()) {
        let firebaseData = dataSnapshot.val()
        console.log('📦 Firebase snapshot alındı:', {
          coordinatorsType: firebaseData?.coordinators ? typeof firebaseData.coordinators : 'undefined',
          coordinatorsIsArray: Array.isArray(firebaseData?.coordinators),
          coordinatorsLength: firebaseData?.coordinators?.length,
        })
        
        // Veri yapısını normalize et - coordinators array veya object olabilir
        if (firebaseData.coordinators && !Array.isArray(firebaseData.coordinators) && typeof firebaseData.coordinators === 'object') {
          console.log('🔄 Coordinators object formatında, array\'e çevriliyor...')
          firebaseData = {
            ...firebaseData,
            coordinators: Object.values(firebaseData.coordinators)
          }
        }
        
        // Executives array veya object olabilir - normalize et
        if (firebaseData.executives && !Array.isArray(firebaseData.executives) && typeof firebaseData.executives === 'object') {
          console.log('🔄 Executives object formatında, array\'e çevriliyor...')
          firebaseData = {
            ...firebaseData,
            executives: Object.values(firebaseData.executives)
          }
        }
        
        // Array'leri normalize et
        if (!firebaseData.coordinators) firebaseData.coordinators = []
        if (!firebaseData.management) firebaseData.management = []
        if (!firebaseData.executives) firebaseData.executives = []
        if (!firebaseData.mainCoordinators) firebaseData.mainCoordinators = []
        
        console.log('✅ Firebase\'den orgData yüklendi')
        console.log('  - Management:', firebaseData.management?.length || 0)
        console.log('  - Executives:', firebaseData.executives?.length || 0)
        console.log('  - Main Coordinators:', firebaseData.mainCoordinators?.length || 0)
        console.log('  - Coordinators:', firebaseData.coordinators?.length || 0)
        
        const cleanedData = cleanDuplicateIds(firebaseData)
        setData(cleanedData)
        
        // localStorage'a da kaydet (yedekleme için)
        try {
          localStorage.setItem(`orgData_${projectId}`, JSON.stringify(cleanedData))
        } catch (e) {
          console.warn('localStorage kaydetme hatası:', e)
        }
      } else {
        console.warn('⚠️ Firebase\'de veri bulunamadı')
      }
      
      if (positionsSnapshot.exists()) {
        const firebasePositions = positionsSnapshot.val()
        if (firebasePositions && Object.keys(firebasePositions).length > 0) {
          const merged = mergeDetailPositionsFromFile(firebasePositions)
          console.log('✅ Firebase\'den positions yüklendi (+ org.json alt birimler)')
          setPositions(merged)
          try {
            localStorage.setItem(`orgPositions_${projectId}`, JSON.stringify(merged))
          } catch (e) {
            console.warn('localStorage kaydetme hatası:', e)
          }
        } else if (Object.keys(initialPositionsFromFile).length > 0) {
          const fromFile = sanitizePositions(initialPositionsFromFile)
          setPositions(fromFile)
          console.log('✅ Pozisyonlar org.json\'dan yüklendi (Firebase boş, alt birimler dahil):', Object.keys(fromFile).length)
        }
      } else if (Object.keys(initialPositionsFromFile).length > 0) {
        setPositions(sanitizePositions(initialPositionsFromFile))
        console.log('✅ Pozisyonlar org.json\'dan yüklendi (Firebase yok):', Object.keys(initialPositionsFromFile).length)
      }
      
      if (connectionsSnapshot.exists()) {
        const firebaseConnections = connectionsSnapshot.val()
        console.log('✅ Firebase\'den connections yüklendi')
        setCustomConnections(firebaseConnections)
        
        // localStorage'a da kaydet
        try {
          localStorage.setItem(`orgConnections_${projectId}`, JSON.stringify(firebaseConnections))
        } catch (e) {
          console.warn('localStorage kaydetme hatası:', e)
        }
      }
      
      console.log('✅✅✅ Firebase verileri başarıyla yüklendi! ✅✅✅')
    } catch (error) {
      console.error('❌ Firebase\'den yükleme hatası:', error)
      throw error
    }
  }, [activeProjectId])

  // InitialData'yı Firebase'deki mevcut verilerle birleştir (sadece eksik olanları ekle)
  const syncInitialDataToFirebase = useCallback(async () => {
    const projectId = activeProjectId || 'main'
    
    try {
      console.log('📤 InitialData Firebase\'e birleştiriliyor...')
      console.log('  - Project ID:', projectId)
      
      // Önce Firebase'deki mevcut verileri oku
      const snapshot = await get(ref(database, `orgData/${projectId}`))
      const existingData = snapshot.exists() ? snapshot.val() : null
      
      if (existingData) {
        console.log('⚠️ Firebase\'de mevcut veriler var!')
        console.log('  - Mevcut Executives:', existingData.executives?.length || 0)
        console.log('  - Mevcut Coordinators:', existingData.coordinators?.length || 0)
        console.log('')
        console.log('❌ İPTAL EDİLDİ: Mevcut veriler korunacak!')
        console.log('💡 Eğer InitialData\'yı yüklemek istiyorsanız, önce Firebase\'deki verileri silin veya yedekleyin.')
        throw new Error('Firebase\'de mevcut veriler var. Mevcut veriler korunuyor.')
      }
      
      // Firebase'de veri yoksa InitialData'yı yükle
      console.log('✅ Firebase\'de veri yok, InitialData yükleniyor...')
      console.log('  - Executives:', initialData.executives?.length || 0)
      console.log('  - Coordinators:', initialData.coordinators?.length || 0)
      
      await set(ref(database, `orgData/${projectId}`), initialData)
      console.log('  ✅ InitialData Firebase\'e yüklendi')
      
      // localStorage'a da kaydet
      try {
        localStorage.setItem(`orgData_${projectId}`, JSON.stringify(initialData))
      } catch (e) {
        console.warn('localStorage kaydetme hatası:', e)
      }
      
      return { success: true, projectId }
    } catch (error) {
      console.error('❌ InitialData Firebase yükleme hatası:', error)
      throw error
    }
  }, [activeProjectId])

  // Firebase'deki executives array'ine Küre Koordinatörlüğü ekle
  const addKureToFirebase = useCallback(async () => {
    if (USE_LOCAL_ONLY) {
      console.log('⚠️ localStorage modu aktif, Firebase işlemi yapılamaz')
      return
    }
    
    const projectId = activeProjectId || 'main'
    
    try {
      console.log('🔍 Firebase\'deki executives kontrol ediliyor...')
      
      // Firebase'deki mevcut verileri oku
      const snapshot = await get(ref(database, `orgData/${projectId}`))
      
      if (!snapshot.exists()) {
        console.log('⚠️ Firebase\'de veri yok, InitialData yükleniyor...')
        await set(ref(database, `orgData/${projectId}`), initialData)
        console.log('✅ InitialData (Küre dahil) Firebase\'e yüklendi')
        return { success: true }
      }
      
      const existingData = snapshot.val()
      let updatedData = { ...existingData }
      
      // Executives array'ini normalize et
      if (!updatedData.executives) {
        updatedData.executives = []
      } else if (!Array.isArray(updatedData.executives)) {
        console.log('🔄 Executives object formatında, array\'e çevriliyor...')
        updatedData.executives = Object.values(updatedData.executives)
      }
      
      console.log('📊 Mevcut executives:', updatedData.executives.length, 'adet')
      console.log('  - Executives listesi:', updatedData.executives.map((e: any) => e.name || e.id).join(', '))
      
      // Küre Koordinatörlüğü var mı kontrol et
      const kureExists = updatedData.executives.some((exec: any) => 
        exec.id === 'kure' || exec.name?.includes('Küre') || exec.name?.includes('KÜRE')
      )
      
      if (kureExists) {
        console.log('✅ Küre Koordinatörlüğü zaten Firebase\'de mevcut')
        // Yine de veriyi güncelle (position, parent kontrolü için)
        const existingKureIndex = updatedData.executives.findIndex((exec: any) => 
          exec.id === 'kure' || exec.name?.includes('Küre') || exec.name?.includes('KÜRE')
        )
        if (existingKureIndex >= 0) {
          const kureFromInitial = initialData.executives.find(e => e.id === 'kure')
          if (kureFromInitial) {
            updatedData.executives[existingKureIndex] = kureFromInitial
            console.log('🔄 Küre Koordinatörlüğü güncellendi (position, parent kontrolü)')
            await set(ref(database, `orgData/${projectId}`), updatedData)
            console.log('✅✅✅ Küre Koordinatörlüğü Firebase\'de güncellendi! ✅✅✅')
          }
        }
        return { success: true }
      }
      
      // Küre Koordinatörlüğü'nü ekle
      const kureFromInitial = initialData.executives.find(e => e.id === 'kure')
      if (kureFromInitial) {
        updatedData.executives.push(kureFromInitial)
        console.log('➕ Küre Koordinatörlüğü executives array\'ine eklendi')
        console.log('  - Küre detayları:', {
          id: kureFromInitial.id,
          name: kureFromInitial.name,
          parent: kureFromInitial.parent,
          position: kureFromInitial.position
        })
        
        // Firebase'e kaydet
        await set(ref(database, `orgData/${projectId}`), updatedData)
        console.log('✅✅✅ Küre Koordinatörlüğü Firebase\'e eklendi! ✅✅✅')
        return { success: true }
      } else {
        console.error('❌ InitialData\'da Küre Koordinatörlüğü bulunamadı')
        console.error('  - InitialData executives:', initialData.executives.map(e => e.id).join(', '))
        return { success: false }
      }
    } catch (error) {
      console.error('❌ Küre ekleme hatası:', error)
      throw error
    }
  }, [activeProjectId])

  // Küre Koordinatörlüğü coordinator'ını Firebase'e ekle/güncelle
  const addKureCoordinatorToFirebase = useCallback(async () => {
    if (USE_LOCAL_ONLY) {
      console.log('⚠️ localStorage modu aktif, Firebase işlemi yapılamaz')
      return
    }
    
    const projectId = activeProjectId || 'main'
    
    try {
      console.log('🔍 Küre Koordinatörlüğü coordinator\'ı Firebase\'e ekleniyor...')
      console.log('  - Project ID:', projectId)
      
      // Firebase'deki mevcut verileri oku
      const snapshot = await get(ref(database, `orgData/${projectId}`))
      
      if (!snapshot.exists()) {
        console.log('⚠️ Firebase\'de veri yok, InitialData yükleniyor...')
        await set(ref(database, `orgData/${projectId}`), initialData)
        console.log('✅ InitialData (Küre coordinator dahil) Firebase\'e yüklendi')
        return { success: true }
      }
      
      const existingData = snapshot.val()
      let updatedData = { ...existingData }
      
      // Coordinators array'ini normalize et
      if (!updatedData.coordinators) {
        updatedData.coordinators = []
      } else if (!Array.isArray(updatedData.coordinators)) {
        console.log('🔄 Coordinators object formatında, array\'e çevriliyor...')
        updatedData.coordinators = Object.values(updatedData.coordinators)
      }
      
      // Küre coordinator'ını initialData'dan al
      const kureCoordinator = initialData.coordinators.find((c: Coordinator) => c.id === 'kure-koordinatorlugu')
      
      if (!kureCoordinator) {
        console.error('❌ InitialData\'da Küre coordinator bulunamadı')
        return { success: false }
      }
      
      // Küre coordinator'ı var mı kontrol et
      const kureCoordExists = updatedData.coordinators.some((c: any) => c.id === 'kure-koordinatorlugu')
      
      if (kureCoordExists) {
        console.log('✅ Küre Koordinatörlüğü coordinator\'ı zaten Firebase\'de mevcut, güncelleniyor...')
        // Güncelle
        updatedData.coordinators = updatedData.coordinators.map((c: any) =>
          c.id === 'kure-koordinatorlugu' ? kureCoordinator : c
        )
      } else {
        console.log('➕ Küre Koordinatörlüğü coordinator\'ı ekleniyor...')
        // Ekle
        updatedData.coordinators = [...updatedData.coordinators, kureCoordinator]
      }
      
      console.log('📊 Küre coordinator detayları:')
      console.log('  - ID:', kureCoordinator.id)
      console.log('  - Title:', kureCoordinator.title)
      console.log('  - Parent:', kureCoordinator.parent)
      console.log('  - SubUnits:', kureCoordinator.subUnits?.length || 0)
      if (kureCoordinator.subUnits && kureCoordinator.subUnits.length > 0) {
        kureCoordinator.subUnits.forEach((subUnit: any, idx: number) => {
          console.log(`    ${idx + 1}. ${subUnit.title} - ${subUnit.people?.length || 0} personel`)
        })
      }
      
      // Firebase'e kaydet
      await set(ref(database, `orgData/${projectId}`), updatedData)
      console.log('✅✅✅ Küre Koordinatörlüğü coordinator\'ı Firebase\'e kaydedildi! ✅✅✅')
      console.log('  - 🌐 Canlıda otomatik olarak görünecek')
      
      return { success: true }
    } catch (error) {
      console.error('❌ Küre coordinator ekleme hatası:', error)
      throw error
    }
  }, [activeProjectId])

  // Lokaldeki verileri Firebase'e sync et
  const syncLocalToFirebase = useCallback(async () => {
    const projectId = activeProjectId || 'main'
    
    try {
      // localStorage'dan verileri oku
      const localData = localStorage.getItem(`orgData_${projectId}`)
      const localPositions = localStorage.getItem(`orgPositions_${projectId}`)
      const localConnections = localStorage.getItem(`orgConnections_${projectId}`)
      const localLocked = localStorage.getItem('orgLocked')

      if (!localData) {
        const errorMsg = '⚠️ localStorage\'da veri bulunamadı! Önce lokalde bir şeyler ekleyin.'
        console.warn(errorMsg)
        throw new Error(errorMsg)
      }

      const parsedData = JSON.parse(localData)
      console.log('📤 Firebase\'e yükleniyor...')
      console.log('  - Project ID:', projectId)
      console.log('  - Coordinators:', parsedData.coordinators?.length || 0)
      
      // Firebase'e yaz - tüm verileri aynı anda yükle
      const promises = [
        set(ref(database, `orgData/${projectId}`), parsedData).then(() => console.log('  ✅ orgData yüklendi')),
      ]
      
      if (localPositions) {
        promises.push(
          set(ref(database, `positions/${projectId}`), JSON.parse(localPositions))
            .then(() => console.log('  ✅ positions yüklendi'))
        )
      }
      
      if (localConnections) {
        promises.push(
          set(ref(database, `connections/${projectId}`), JSON.parse(localConnections))
            .then(() => console.log('  ✅ connections yüklendi'))
        )
      }
      
      if (localLocked !== null) {
        promises.push(
          set(ref(database, 'settings/locked'), localLocked === 'true')
            .then(() => console.log('  ✅ locked durumu yüklendi'))
        )
      }
      
      promises.push(
        set(ref(database, 'settings/activeProjectId'), projectId)
          .then(() => console.log('  ✅ activeProjectId yüklendi'))
      )
      
      await Promise.all(promises)

      console.log('')
      console.log('✅✅✅ TÜM VERİLER FIREBASE\'E BAŞARIYLA YÜKLENDİ! ✅✅✅')
      console.log('📍 Project ID:', projectId)
      console.log('🌐 Canlıda (production) otomatik olarak Firebase\'den yüklenecek')
      console.log('💡 Production\'da Storage Mode: Firebase (USE_LOCAL_ONLY = false)')
      console.log('')
      
      // Firebase'den doğrulama oku
      try {
        const snapshot = await get(ref(database, `orgData/${projectId}`))
        if (snapshot.exists()) {
          const firebaseData = snapshot.val()
          console.log('✅ DOĞRULAMA: Firebase\'de veri mevcut!')
          console.log('  - Firebase\'deki coordinators:', firebaseData.coordinators?.length || 0)
          if (firebaseData.coordinators && firebaseData.coordinators.length > 0) {
            const firstCoord = firebaseData.coordinators[0]
            console.log('  - İlk coordinator:', firstCoord.title)
            if (firstCoord.deputies && firstCoord.deputies.length > 0) {
              console.log('    - Deputies:', firstCoord.deputies.length, '- İlk:', firstCoord.deputies[0].name)
            }
            if (firstCoord.subUnits && firstCoord.subUnits.length > 0) {
              console.log('    - SubUnits:', firstCoord.subUnits.length, '- İlk:', firstCoord.subUnits[0].title)
            }
          }
          console.log('')
          console.log('🎉 BAŞARILI! Canlıda bu veriler görünecek.')
        } else {
          console.warn('⚠️ DOĞRULAMA: Firebase\'de veri bulunamadı!')
        }
      } catch (verifyError) {
        console.warn('⚠️ Doğrulama hatası:', verifyError)
      }
      
      return { success: true, projectId }
    } catch (error) {
      console.error('❌ Firebase\'e yükleme hatası:', error)
      throw error
    }
  }, [activeProjectId])

  // Reset to empty canvas
  const resetToEmpty = useCallback(() => {
    const emptyData: OrgData = {
      management: [],
      executives: [],
      mainCoordinators: [],
      coordinators: []
    }
    setData(emptyData)
    if (!USE_LOCAL_ONLY) {
      saveToFirebase(emptyData)
    } else {
      saveToFirebase(emptyData) // localStorage'a kaydet
    }
  }, [saveToFirebase])

  // Restore data from snapshot (for Undo/Redo)
  const restoreData = useCallback((newData: OrgData) => {
    setData(newData)
    if (!USE_LOCAL_ONLY) {
      saveToFirebase(newData)
    } else {
      saveToFirebase(newData) // localStorage'a kaydet
    }
  }, [saveToFirebase])

  // Update coordinator
  const updateCoordinator = useCallback((id: string, updates: Partial<Coordinator>) => {
    if (!id || !updates) {
      console.error('❌ updateCoordinator: Geçersiz parametreler', { id, updates })
      return
    }

    setData(prev => {
      try {
        // Tüm array'lerde ara: coordinators, mainCoordinators, executives
        const coordinator = prev.coordinators.find(c => c.id === id)
        const mainCoordinator = prev.mainCoordinators?.find(c => c.id === id)
        const executive = prev.executives?.find(e => e.id === id)
        
        if (!coordinator && !mainCoordinator && !executive) {
          console.warn('⚠️ updateCoordinator: Koordinatör bulunamadı (coordinators, mainCoordinators, executives içinde)', { id })
          // Hata verme, sadece uyar - belki başka bir yerde güncelleniyor
          return prev
        }
        
        // Hangi array'de bulunduysa orada güncelle
        const newData = { ...prev }
        
        if (coordinator) {
          newData.coordinators = prev.coordinators.map(c =>
            c.id === id ? { ...c, ...updates } : c
          )
        } else if (mainCoordinator) {
          newData.mainCoordinators = (prev.mainCoordinators || []).map(c =>
            c.id === id ? { ...c, ...updates } : c
          )
        } else if (executive) {
          // Executive'ler için sadece ilgili alanları güncelle
          newData.executives = (prev.executives || []).map(e =>
            e.id === id ? { ...e, ...updates } : e
          )
        }
        
        saveToFirebase(newData)
        return newData
      } catch (error) {
        console.error('❌ updateCoordinator hatası:', error)
        return prev
      }
    })
  }, [saveToFirebase])

  // Add sub unit
  const addSubUnit = useCallback((coordinatorId: string, subUnit: Omit<SubUnit, 'id'>) => {
    if (!coordinatorId || !subUnit || !subUnit.title) {
      console.error('❌ addSubUnit: Geçersiz parametreler', { coordinatorId, subUnit })
      return
    }
    
    setData(prev => {
      try {
        // Duplicate kontrolü - aynı title'a sahip subunit var mı?
        const coordinator = prev.coordinators.find(c => c.id === coordinatorId)
        
        if (!coordinator) {
          console.error('❌ addSubUnit: Koordinatör bulunamadı', { coordinatorId })
          return prev
        }
        
        const existingSubUnit = coordinator?.subUnits?.find(su => su.title === subUnit.title)

        if (existingSubUnit) {
          // Zaten varsa, mevcut data'yı döndür (ekleme yapma)
          return prev
        }

        const newSubUnit: SubUnit = {
          ...subUnit,
          id: generateId(),
        }

        const newData = {
          ...prev,
          coordinators: prev.coordinators.map(c =>
            c.id === coordinatorId
              ? { ...c, subUnits: [...(c.subUnits || []), newSubUnit], hasDetailPage: true }
              : c
          )
        }
        saveToFirebase(newData)
        return newData
      } catch (error) {
        console.error('❌ addSubUnit hatası:', error)
        return prev
      }
    })
  }, [generateId, saveToFirebase])

  // Add deputy
  const addDeputy = useCallback((coordinatorId: string, deputy: Omit<Deputy, 'id'>) => {
    if (!coordinatorId || !deputy || !deputy.name) {
      console.error('❌ addDeputy: Geçersiz parametreler', { coordinatorId, deputy })
      return
    }
    
    setData(prev => {
      try {
        // Duplicate kontrolü - aynı name ve title'a sahip deputy var mı?
        const coordinator = prev.coordinators.find(c => c.id === coordinatorId)
        
        if (!coordinator) {
          console.error('❌ addDeputy: Koordinatör bulunamadı', { coordinatorId })
          return prev
        }
        
        const existingDeputy = coordinator?.deputies?.find(d =>
          d.name === deputy.name && d.title === deputy.title
        )

        if (existingDeputy) {
          // Zaten varsa, mevcut data'yı döndür (ekleme yapma)
          return prev
        }

        const newDeputy: Deputy = {
          ...deputy,
          id: generateId(),
        }

        const newData = {
          ...prev,
          coordinators: prev.coordinators.map(c =>
            c.id === coordinatorId
              ? { ...c, deputies: [...(c.deputies || []), newDeputy], hasDetailPage: true }
              : c
          )
        }
        saveToFirebase(newData)
        return newData
      } catch (error) {
        console.error('❌ addDeputy hatası:', error)
        return prev
      }
    })
  }, [generateId, saveToFirebase])

  // Add responsibility
  const addResponsibility = useCallback((coordinatorId: string, responsibility: string) => {
    setData(prev => {
      const newData = {
        ...prev,
        coordinators: prev.coordinators.map(c =>
          c.id === coordinatorId
            ? { ...c, responsibilities: [...(c.responsibilities || []), responsibility] }
            : c
        )
      }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Add responsibility to subUnit
  const addSubUnitResponsibility = useCallback((coordinatorId: string, subUnitId: string, responsibility: string) => {
    if (!coordinatorId || !subUnitId || !responsibility) {
      console.error('❌ addSubUnitResponsibility: Geçersiz parametreler', { coordinatorId, subUnitId, responsibility })
      return
    }
    
    setData(prev => {
      try {
        const coordinator = prev.coordinators.find(c => c.id === coordinatorId)
        if (!coordinator) {
          console.error('❌ addSubUnitResponsibility: Koordinatör bulunamadı', { coordinatorId })
          return prev
        }
        
        const subUnit = coordinator.subUnits?.find(su => su.id === subUnitId)
        if (!subUnit) {
          console.error('❌ addSubUnitResponsibility: Alt birim bulunamadı', { coordinatorId, subUnitId })
          return prev
        }
        
        // Duplicate kontrolü
        const existingResponsibility = subUnit.responsibilities?.find(r => r === responsibility)
        if (existingResponsibility) {
          console.log('⚠️ addSubUnitResponsibility: Bu görev zaten mevcut', { responsibility })
          return prev
        }
        
        const newData = {
          ...prev,
          coordinators: prev.coordinators.map(c =>
            c.id === coordinatorId
              ? {
                  ...c,
                  subUnits: (c.subUnits || []).map(su =>
                    su.id === subUnitId
                      ? { ...su, responsibilities: [...(su.responsibilities || []), responsibility] }
                      : su
                  )
                }
              : c
          )
        }
        saveToFirebase(newData)
        return newData
      } catch (error) {
        console.error('❌ addSubUnitResponsibility hatası:', error)
        return prev
      }
    })
  }, [saveToFirebase])

  // Add person to sub unit
  const addPerson = useCallback((coordinatorId: string, subUnitId: string, person: Omit<Person, 'id'>) => {
    if (!coordinatorId || !subUnitId || !person || !person.name) {
      console.error('❌ addPerson: Geçersiz parametreler', { coordinatorId, subUnitId, person })
      return
    }
    
    setData(prev => {
      try {
        // Duplicate kontrolü - aynı name ve title'a sahip person var mı?
        const coordinator = prev.coordinators.find(c => c.id === coordinatorId)
        
        if (!coordinator) {
          console.error('❌ addPerson: Koordinatör bulunamadı', { coordinatorId })
          return prev
        }
        
        const subUnit = coordinator?.subUnits?.find(su => su.id === subUnitId)
        
        if (!subUnit) {
          console.error('❌ addPerson: Alt birim bulunamadı', { coordinatorId, subUnitId })
          return prev
        }
        
        const existingPerson = subUnit?.people?.find(p =>
          p.name === person.name && p.title === (person.title || '')
        )

        if (existingPerson) {
          // Zaten varsa, mevcut data'yı döndür (ekleme yapma)
          return prev
        }

        const newPerson: Person = {
          ...person,
          id: generateId(),
        }

        const newData = {
          ...prev,
          coordinators: prev.coordinators.map(c =>
            c.id === coordinatorId
              ? {
                  ...c,
                  subUnits: (c.subUnits || []).map(su =>
                    su.id === subUnitId
                      ? { ...su, people: [...(su.people || []), newPerson] }
                      : su
                  )
                }
              : c
          )
        }
        
        try {
          saveToFirebase(newData)
        } catch (firebaseError) {
          console.error('❌ addPerson: Firebase kaydetme hatası:', firebaseError)
          // Firebase hatası olsa bile state'i güncelle
        }
        
        return newData
      } catch (error) {
        console.error('❌ addPerson hatası:', error)
        return prev
      }
    })
  }, [generateId, saveToFirebase])

  // Update person in sub unit
  const updatePerson = useCallback((coordinatorId: string, subUnitId: string, personId: string, updates: Partial<Person>) => {
    setData(prev => {
      const newData = {
        ...prev,
        coordinators: prev.coordinators.map(c =>
          c.id === coordinatorId
            ? {
              ...c,
              subUnits: (c.subUnits || []).map(su =>
                su.id === subUnitId
                  ? {
                    ...su,
                    people: (su.people || []).map(p =>
                      p.id === personId ? { ...p, ...updates } : p
                    )
                  }
                  : su
              )
            }
            : c
        )
      }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Delete person from sub unit
  const deletePerson = useCallback((coordinatorId: string, subUnitId: string, personId: string) => {
    setData(prev => {
      const newData = {
        ...prev,
        coordinators: prev.coordinators.map(c =>
          c.id === coordinatorId
            ? {
                ...c,
                subUnits: (c.subUnits || []).map(su =>
                  su.id === subUnitId
                    ? {
                        ...su,
                        people: (su.people || []).filter(p => p.id !== personId)
                      }
                    : su
                )
              }
            : c
        )
      }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Move person from one sub-unit to another
  const movePerson = useCallback((fromCoordinatorId: string, fromSubUnitId: string, personId: string, toCoordinatorId: string, toSubUnitId: string) => {
    setData(prev => {
      // Find the person to move
      let personToMove: Person | null = null
      
      const fromCoordinator = prev.coordinators.find(c => c.id === fromCoordinatorId)
      if (fromCoordinator) {
        const fromSubUnit = fromCoordinator.subUnits?.find(su => su.id === fromSubUnitId)
        if (fromSubUnit) {
          personToMove = fromSubUnit.people?.find(p => p.id === personId) || null
        }
      }

      if (!personToMove) return prev

      // Remove from old location and add to new location
      const newData = {
        ...prev,
        coordinators: prev.coordinators.map(c => {
          if (c.id === fromCoordinatorId) {
            // Remove from old sub-unit
            return {
              ...c,
              subUnits: (c.subUnits || []).map(su =>
                su.id === fromSubUnitId
                  ? {
                      ...su,
                      people: (su.people || []).filter(p => p.id !== personId)
                    }
                  : su
              )
            }
          }
          if (c.id === toCoordinatorId) {
            // Add to new sub-unit
            return {
              ...c,
              subUnits: (c.subUnits || []).map(su =>
                su.id === toSubUnitId
                  ? {
                      ...su,
                      people: [...(su.people || []), personToMove!]
                    }
                  : su
              )
            }
          }
          return c
        })
      }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Delete sub unit
  const deleteSubUnit = useCallback((coordinatorId: string, subUnitId: string) => {
    setData(prev => {
      // Önce koordinatörü bul ve kontrol et
      const coordinator = prev.coordinators.find(c => c.id === coordinatorId)
      if (!coordinator) {
        console.error('❌ deleteSubUnit: Koordinatör bulunamadı', { coordinatorId })
        return prev
      }
      
      // SubUnit'in var olup olmadığını kontrol et
      const subUnitExists = coordinator.subUnits?.some(su => su.id === subUnitId)
      if (!subUnitExists) {
        console.error('❌ deleteSubUnit: Alt birim bulunamadı', { coordinatorId, subUnitId })
        return prev
      }
      
      const newData = {
        ...prev,
        coordinators: prev.coordinators.map(c =>
          c.id === coordinatorId
            ? { ...c, subUnits: (c.subUnits || []).filter(su => su.id !== subUnitId) }
            : c
        )
      }
      
      // State'i güncelle ve kaydet
      // saveToFirebase içinde setData çağrılıyor ama aynı veri olduğu için sorun olmaz
      // Ancak önce state'i güncelleyelim, sonra kaydedelim
      console.log('🗑️ deleteSubUnit: Alt birim siliniyor', { coordinatorId, subUnitId })
      saveToFirebase(newData)
      
      return newData
    })
  }, [saveToFirebase])

  // Update sub unit (normKadro, responsibilities vb.)
  const updateSubUnit = useCallback((coordinatorId: string, subUnitId: string, updates: Partial<SubUnit>) => {
    if (!coordinatorId || !subUnitId || !updates) {
      console.error('❌ updateSubUnit: Geçersiz parametreler', { coordinatorId, subUnitId, updates })
      return
    }
    
    setData(prev => {
      try {
        // Koordinatör kontrolü
        const coordinator = prev.coordinators.find(c => c.id === coordinatorId)
        if (!coordinator) {
          console.error('❌ updateSubUnit: Koordinatör bulunamadı', { coordinatorId })
          return prev
        }
        
        // SubUnit kontrolü
        const subUnit = coordinator.subUnits?.find(su => su.id === subUnitId)
        if (!subUnit) {
          console.error('❌ updateSubUnit: Alt birim bulunamadı', { coordinatorId, subUnitId })
          return prev
        }
        
        // undefined değerleri temizle - sadece tanımlı değerleri kopyala
        const cleanedUpdates: Partial<SubUnit> = {}
        if (updates.id !== undefined) cleanedUpdates.id = updates.id
        if (updates.title !== undefined) cleanedUpdates.title = updates.title
        if (updates.people !== undefined) cleanedUpdates.people = updates.people
        if (updates.responsibilities !== undefined) cleanedUpdates.responsibilities = updates.responsibilities
        if (updates.description !== undefined) cleanedUpdates.description = updates.description
        if (updates.normKadro !== undefined) cleanedUpdates.normKadro = updates.normKadro
        if (updates.deputyId !== undefined) cleanedUpdates.deputyId = updates.deputyId
        
        const newData = {
          ...prev,
          coordinators: prev.coordinators.map(c =>
            c.id === coordinatorId
              ? {
                  ...c,
                  subUnits: (c.subUnits || []).map(su =>
                    su.id === subUnitId ? { ...su, ...cleanedUpdates } : su
                  )
                }
              : c
          )
        }
        
        try {
          saveToFirebase(newData)
        } catch (firebaseError) {
          console.error('❌ updateSubUnit: Firebase kaydetme hatası:', firebaseError)
          // Firebase hatası olsa bile state'i güncelle
        }
        
        return newData
      } catch (error) {
        console.error('❌ updateSubUnit hatası:', error)
        return prev
      }
    })
  }, [saveToFirebase])

  // Şehir bazlı personel ekleme (İl Sorumlusu veya Deneyap Sorumlusu)
  const addCityPerson = useCallback((city: string, role: 'ilSorumlusu' | 'deneyapSorumlusu', person: Omit<Person, 'id'>) => {
    setData(prev => {
      const cityPersonnel = prev.cityPersonnel || []
      const existingCity = cityPersonnel.find(cp => cp.city === city)

      const newPerson: Person = {
        ...person,
        id: `person-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      }

      let newCityPersonnel: CityPersonnel[]
      if (existingCity) {
        newCityPersonnel = cityPersonnel.map(cp =>
          cp.city === city
            ? { ...cp, [role]: newPerson }
            : cp
        )
      } else {
        newCityPersonnel = [
          ...cityPersonnel,
          { 
            id: `city-${Date.now()}`, 
            city, 
            [role]: newPerson,
            people: [] // Geriye uyumluluk için
          }
        ]
      }

      const newData = { ...prev, cityPersonnel: newCityPersonnel }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Şehir bazlı personel güncelleme
  const updateCityPerson = useCallback((city: string, role: 'ilSorumlusu' | 'deneyapSorumlusu', personId: string, updates: Partial<Person>) => {
    setData(prev => {
      const newCityPersonnel = (prev.cityPersonnel || []).map(cp => {
        if (cp.city !== city) return cp
        
        const currentPerson = cp[role]
        if (currentPerson?.id === personId) {
          return {
            ...cp,
            [role]: { ...currentPerson, ...updates }
          }
        }
        return cp
      })

      const newData = { ...prev, cityPersonnel: newCityPersonnel }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Şehir bazlı personel silme
  const deleteCityPerson = useCallback((city: string, role: 'ilSorumlusu' | 'deneyapSorumlusu', personId: string) => {
    setData(prev => {
      const newCityPersonnel = (prev.cityPersonnel || []).map(cp => {
        if (cp.city !== city) return cp
        
        const currentPerson = cp[role]
        if (currentPerson?.id === personId) {
          return {
            ...cp,
            [role]: undefined
          }
        }
        return cp
      }).filter(cp => cp.ilSorumlusu || cp.deneyapSorumlusu || (cp.people && cp.people.length > 0)) // Boş şehirleri kaldır

      const newData = { ...prev, cityPersonnel: newCityPersonnel }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Tüm şehir personelini getir
  const getCityPersonnel = useCallback((): CityPersonnel[] => {
    return data.cityPersonnel || []
  }, [data.cityPersonnel])

  // Bölge sorumlusu ekleme
  const addRegionPerson = useCallback((region: string, person: Omit<Person, 'id'>) => {
    setData(prev => {
      const regionPersonnel = prev.regionPersonnel || []
      const existingRegion = regionPersonnel.find(rp => rp.region === region)

      const newPerson: Person = {
        ...person,
        id: `person-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      }

      let newRegionPersonnel: RegionPersonnel[]
      if (existingRegion) {
        newRegionPersonnel = regionPersonnel.map(rp =>
          rp.region === region
            ? { ...rp, bolgeSorumlusu: newPerson }
            : rp
        )
      } else {
        newRegionPersonnel = [
          ...regionPersonnel,
          { 
            id: `region-${Date.now()}`, 
            region, 
            bolgeSorumlusu: newPerson
          }
        ]
      }

      const newData = { ...prev, regionPersonnel: newRegionPersonnel }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Bölge sorumlusu güncelleme
  const updateRegionPerson = useCallback((region: string, personId: string, updates: Partial<Person>) => {
    setData(prev => {
      const newRegionPersonnel = (prev.regionPersonnel || []).map(rp => {
        if (rp.region !== region) return rp
        
        if (rp.bolgeSorumlusu?.id === personId) {
          return {
            ...rp,
            bolgeSorumlusu: { ...rp.bolgeSorumlusu, ...updates }
          }
        }
        return rp
      })

      const newData = { ...prev, regionPersonnel: newRegionPersonnel }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Bölge sorumlusu silme
  const deleteRegionPerson = useCallback((region: string, personId: string) => {
    setData(prev => {
      const newRegionPersonnel = (prev.regionPersonnel || [])
        .map(rp => {
          if (rp.region !== region) return rp
          if (rp.bolgeSorumlusu?.id === personId) {
            return { ...rp, bolgeSorumlusu: undefined }
          }
          return rp
        })
        .filter(rp => rp.bolgeSorumlusu) // Boş bölgeleri kaldır

      const newData = { ...prev, regionPersonnel: newRegionPersonnel }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Tüm bölge personelini getir
  const getRegionPersonnel = useCallback((): RegionPersonnel[] => {
    return data.regionPersonnel || []
  }, [data.regionPersonnel])

  // Tüm personeli getir (koordinatör, deputy, alt birim personeli, şehir personeli)
  const getAllPersonnel = useCallback(() => {
    const allPersonnel: Array<{
      person: Person
      type: 'coordinator' | 'deputy' | 'subunit-person' | 'city-person'
      coordinatorId?: string
      coordinatorTitle?: string
      subUnitId?: string
      subUnitTitle?: string
      city?: string
      role?: 'ilSorumlusu' | 'deneyapSorumlusu' // Şehir personeli için role
    }> = []

    // Koordinatörler
    data.coordinators.forEach(coord => {
      if (coord.coordinator?.name) {
        allPersonnel.push({
          person: {
            id: coord.coordinator.name || `coord-${coord.id}`,
            name: coord.coordinator.name,
            title: coord.coordinator.title || 'Koordinatör',
            color: coord.coordinator.color,
            jobDescription: coord.responsibilities?.join('\n') || '',
          },
          type: 'coordinator',
          coordinatorId: coord.id,
          coordinatorTitle: coord.title,
        })
      }
    })

    // Deputies (Koordinatör Yardımcıları)
    data.coordinators.forEach(coord => {
      coord.deputies?.forEach(deputy => {
        allPersonnel.push({
          person: {
            id: deputy.id,
            name: deputy.name,
            title: deputy.title || '',
            color: deputy.color,
            jobDescription: deputy.responsibilities?.join('\n') || '',
          },
          type: 'deputy',
          coordinatorId: coord.id,
          coordinatorTitle: coord.title,
        })
      })
    })

    // Alt birim personeli
    data.coordinators.forEach(coord => {
      coord.subUnits?.forEach(subUnit => {
        subUnit.people?.forEach(person => {
          allPersonnel.push({
            person: {
              ...person,
              jobDescription: person.jobDescription || subUnit.responsibilities?.join('\n') || '',
            },
            type: 'subunit-person',
            coordinatorId: coord.id,
            coordinatorTitle: coord.title,
            subUnitId: subUnit.id,
            subUnitTitle: subUnit.title,
          })
        })
      })
    })

    // Şehir personeli (Toplumsal Çalışmalar için) - İl Sorumlusu ve Deneyap Sorumlusu
    data.cityPersonnel?.forEach(cityData => {
      if (cityData.ilSorumlusu) {
        allPersonnel.push({
          person: cityData.ilSorumlusu,
          type: 'city-person' as const,
          city: cityData.city,
          role: 'ilSorumlusu' as const,
        })
      }
      if (cityData.deneyapSorumlusu) {
        allPersonnel.push({
          person: cityData.deneyapSorumlusu,
          type: 'city-person' as const,
          city: cityData.city,
          role: 'deneyapSorumlusu' as const,
        })
      }
      // Geriye uyumluluk için people array'ini de kontrol et
      cityData.people?.forEach(person => {
        allPersonnel.push({
          person,
          type: 'city-person' as const,
          city: cityData.city,
        })
      })
    })

    return allPersonnel
  }, [data])

  // Delete deputy
  const deleteDeputy = useCallback((coordinatorId: string, deputyId: string) => {
    setData(prev => {
      const newData = {
        ...prev,
        coordinators: prev.coordinators.map(c =>
          c.id === coordinatorId
            ? { ...c, deputies: (c.deputies || []).filter(d => d.id !== deputyId) }
            : c
        )
      }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Delete coordinator
  const deleteCoordinator = useCallback((id: string) => {
    setData(prev => {
      // Önce koordinatörün var olup olmadığını kontrol et
      const coordinatorExists = prev.coordinators.some(c => c.id === id)
      if (!coordinatorExists) {
        console.error('❌ deleteCoordinator: Koordinatör bulunamadı', { id })
        return prev
      }
      
      const newData = {
        ...prev,
        coordinators: prev.coordinators.filter(c => c.id !== id)
      }
      
      // State'i güncelle ve kaydet
      // saveToFirebase içinde setData çağrılıyor ama aynı veri olduğu için sorun olmaz
      // Ancak önce state'i güncelleyelim, sonra kaydedelim
      console.log('🗑️ deleteCoordinator: Koordinatör siliniyor', { id })
      saveToFirebase(newData)
      
      return newData
    })
  }, [saveToFirebase])

  // Delete any node by type
  const deleteNode = useCallback((id: string, nodeType: string) => {
    setData(prev => {
      let newData: OrgData
      switch (nodeType) {
        case 'chairman':
          newData = { ...prev, management: prev.management.filter(m => m.id !== id) }
          break
        case 'executive':
          newData = { ...prev, executives: prev.executives.filter(e => e.id !== id) }
          break
        case 'mainCoordinator':
          newData = { ...prev, mainCoordinators: prev.mainCoordinators.filter(mc => mc.id !== id) }
          break
        case 'coordinator':
        case 'subCoordinator':
          newData = { ...prev, coordinators: prev.coordinators.filter(c => c.id !== id) }
          break
        default:
          newData = prev
      }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Add new coordinator
  const addCoordinator = useCallback((parentId: string, coordinator: Omit<Coordinator, 'id'> & { position?: { x: number; y: number } }) => {
    const parent = data.coordinators.find(c => c.id === parentId) ||
      data.mainCoordinators.find(m => m.id === parentId)

    const siblingCount = data.coordinators.filter(c => c.parent === parentId).length

    // Unique ID oluştur ve duplicate kontrolü yap
    let newId = generateId()
    let attempts = 0
    while (data.coordinators.some(c => c.id === newId) || data.mainCoordinators.some(m => m.id === newId)) {
      newId = generateId()
      attempts++
      if (attempts > 10) {
        console.error('⚠️ Unique ID oluşturulamadı, fallback ID kullanılıyor')
        newId = `coord-${Date.now()}-${Math.random().toString(36).substr(2, 15)}`
        break
      }
    }

    const newCoordinator: Coordinator = {
      ...coordinator,
      id: newId,
      position: coordinator.position || {
        x: (parent?.position.x || 500) + (siblingCount * 170),
        y: (parent?.position.y || 300) + 100,
      },
      parent: parentId,
      deputies: coordinator.deputies || [],
      subUnits: coordinator.subUnits || [],
    }

    setData(prev => {
      const newData = {
        ...prev,
        coordinators: [...prev.coordinators, newCoordinator]
      }
      saveToFirebase(newData)
      return newData
    })
  }, [data, generateId, saveToFirebase])

  // Add new management (chairman)
  const addManagement = useCallback((management: Omit<Management, 'id'>) => {
    const newManagement: Management = {
      ...management,
      id: generateId(),
    }
    setData(prev => {
      const newData = {
        ...prev,
        management: [...prev.management, newManagement]
      }
      saveToFirebase(newData)
      return newData
    })
  }, [generateId, saveToFirebase])

  // Add new executive
  const addExecutive = useCallback((executive: Omit<Executive, 'id'>) => {
    const newExecutive: Executive = {
      ...executive,
      id: generateId(),
    }
    setData(prev => {
      const newData = {
        ...prev,
        executives: [...prev.executives, newExecutive]
      }
      saveToFirebase(newData)
      return newData
    })
  }, [generateId, saveToFirebase])

  // Update executive (pozisyon güncelleme için)
  const updateExecutive = useCallback((id: string, updates: Partial<Executive>) => {
    if (!id || !updates) {
      console.error('❌ updateExecutive: Geçersiz parametreler', { id, updates })
      return
    }
    
    setData(prev => {
      try {
        const executive = prev.executives.find(e => e.id === id)
        if (!executive) {
          console.error('❌ updateExecutive: Executive bulunamadı', { id })
          return prev
        }
        
        const newData = {
          ...prev,
          executives: prev.executives.map(e =>
            e.id === id ? { ...e, ...updates } : e
          )
        }
        saveToFirebase(newData)
        return newData
      } catch (error) {
        console.error('❌ updateExecutive hatası:', error)
        return prev
      }
    })
  }, [saveToFirebase])

  // Add new main coordinator
  const addMainCoordinator = useCallback((mainCoordinator: Omit<MainCoordinator, 'id'>) => {
    const newMainCoordinator: MainCoordinator = {
      ...mainCoordinator,
      id: generateId(),
    }
    setData(prev => {
      const newData = {
        ...prev,
        mainCoordinators: [...prev.mainCoordinators, newMainCoordinator]
      }
      saveToFirebase(newData)
      return newData
    })
  }, [generateId, saveToFirebase])

  // Link schema to coordinator
  const linkSchemaToCoordinator = useCallback((schemaId: string, coordinatorId: string) => {
    if (USE_LOCAL_ONLY) return
    // Ana şema verisini al ve güncelle
    get(ref(database, 'orgData/main')).then(snapshot => {
      const mainData = snapshot.val() as OrgData
      if (mainData) {
        const updatedCoordinators = mainData.coordinators.map(coord =>
          coord.id === coordinatorId
            ? { ...coord, linkedSchemaId: schemaId, hasDetailPage: true }
            : coord
        )
        set(ref(database, 'orgData/main'), { ...mainData, coordinators: updatedCoordinators })
      }
    })
  }, [])

  // Unlink schema from coordinator
  const unlinkSchemaFromCoordinator = useCallback((coordinatorId: string) => {
    if (USE_LOCAL_ONLY) return
    setData(prev => {
      const newData = {
        ...prev,
        coordinators: prev.coordinators.map(coord =>
          coord.id === coordinatorId
            ? { ...coord, linkedSchemaId: undefined }
            : coord
        )
      }
      saveToFirebase(newData)
      return newData
    })
  }, [saveToFirebase])

  // Get linked schema data
  const getLinkedSchemaData = useCallback((schemaId: string): OrgData | null => {
    // Bu senkron bir fonksiyon olduğu için Firebase'den anlık okuma yapmak zor
    // Şimdilik null döndürüyoruz, gerekirse ayrı bir async fonksiyon yazılabilir
    return null
  }, [])

  return (
    <OrgDataContext.Provider value={{
      data,
      projects,
      activeProjectId,
      isLocked,
      positions,
      positionsSnapshotReceived,
      customConnections,
      isLoading,
      updateCoordinator,
      addSubUnit,
      addDeputy,
      addResponsibility,
      addPerson,
      updatePerson,
      deletePerson,
      movePerson,
      deleteSubUnit,
      updateSubUnit,
      addCityPerson,
      updateCityPerson,
      deleteCityPerson,
      getCityPersonnel,
      addRegionPerson,
      updateRegionPerson,
      deleteRegionPerson,
      getRegionPersonnel,
      getAllPersonnel,
      deleteDeputy,
      deleteCoordinator,
      deleteNode,
      addCoordinator,
      addManagement,
      addExecutive,
      updateExecutive,
      addMainCoordinator,
      addSubUnitResponsibility,
      linkSchemaToCoordinator,
      unlinkSchemaFromCoordinator,
      getLinkedSchemaData,
      resetToEmpty,
      restoreData,
      saveData,
      loadData,
      syncLocalToFirebase,
      syncInitialDataToFirebase,
      addKureToFirebase,
      addKureCoordinatorToFirebase,
      setActiveProject,
      createProject,
      deleteProject,
      setLocked,
      updatePositions,
      addConnection,
      removeConnection,
      pushConnectionsToFirebase,
      savedViewport,
      saveViewportToFirebase,
      expandedCoordinatorId,
      setExpandedCoordinatorId,
      updateConnection,
    }}>
      {children}
    </OrgDataContext.Provider>
  )
}

export function useOrgData() {
  const context = useContext(OrgDataContext)
  if (!context) {
    throw new Error('useOrgData must be used within OrgDataProvider')
  }
  return context
}
