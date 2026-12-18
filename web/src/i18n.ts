import { createContext, useContext } from 'react';
import { UI } from './translations';

export type Lang = 'en' | 'fr' | 'ar';
type Dict = Record<string, string>;

// Navigation and shared UI strings. Untranslated keys fall back to English.
const en: Dict = {
  overview: 'Growth Overview', profile: 'Business Profile', intake: 'AI Intake', data: 'Business Data', intelligence: 'Intelligence', market: 'Market Intelligence',
  opportunities: 'Opportunities', strategies: 'Strategies', approvals: 'Approvals', execution: 'Execution Center', performance: 'Growth Evidence',
  integrations: 'Connected Platforms', team: 'Team', tasks: 'Tasks', warnings: 'Accountability', notifications: 'Notifications', ai: 'AI Jobs', aiControls: 'AI Controls', admin: 'Administration',
  dropFiles: 'Drop files here', dropHint: 'Any format: spreadsheets, PDFs, documents, images, archives. No need to choose a category.', browse: 'Choose files', upload: 'Add files',
  signIn: 'Sign in', signOut: 'Sign out', register: 'Create company workspace', email: 'Email', password: 'Password', save: 'Save', cancel: 'Cancel', loading: 'Loading…', empty: 'Nothing here yet.',
  growth: 'Growth', dataNav: 'Data', teamNav: 'Team', adminNav: 'Company',
};
const fr: Dict = {
  overview: 'Vue de croissance', profile: 'Profil d’entreprise', intake: 'Dépôt IA', data: 'Données', intelligence: 'Intelligence', market: 'Marché',
  opportunities: 'Opportunités', strategies: 'Stratégies', approvals: 'Approbations', execution: 'Exécution', performance: 'Résultats',
  integrations: 'Plateformes connectées', team: 'Équipe', tasks: 'Tâches', warnings: 'Responsabilisation', notifications: 'Notifications', ai: 'Tâches IA', aiControls: 'Contrôles IA', admin: 'Administration',
  dropFiles: 'Déposez vos fichiers ici', dropHint: 'Tout format : tableurs, PDF, documents, images, archives. Aucune catégorie à choisir.', browse: 'Choisir des fichiers', upload: 'Ajouter des fichiers',
  signIn: 'Se connecter', signOut: 'Se déconnecter', register: 'Créer l’espace entreprise', email: 'E-mail', password: 'Mot de passe', save: 'Enregistrer', cancel: 'Annuler', loading: 'Chargement…', empty: 'Rien pour le moment.',
  growth: 'Croissance', dataNav: 'Données', teamNav: 'Équipe', adminNav: 'Entreprise',
};
const ar: Dict = {
  overview: 'نظرة عامة على النمو', profile: 'ملف النشاط', intake: 'الإدخال الذكي', data: 'بيانات النشاط', intelligence: 'التحليلات', market: 'السوق',
  opportunities: 'الفرص', strategies: 'الاستراتيجيات', approvals: 'الموافقات', execution: 'مركز التنفيذ', performance: 'أدلة النمو',
  integrations: 'المنصات المتصلة', team: 'الفريق', tasks: 'المهام', warnings: 'المساءلة', notifications: 'الإشعارات', ai: 'مهام الذكاء الاصطناعي', aiControls: 'صلاحيات الذكاء الاصطناعي', admin: 'الإدارة',
  dropFiles: 'أفلت الملفات هنا', dropHint: 'أي صيغة: جداول، PDF، مستندات، صور، أرشيفات. لا حاجة لاختيار فئة.', browse: 'اختر ملفات', upload: 'إضافة ملفات',
  signIn: 'تسجيل الدخول', signOut: 'تسجيل الخروج', register: 'إنشاء مساحة الشركة', email: 'البريد الإلكتروني', password: 'كلمة المرور', save: 'حفظ', cancel: 'إلغاء', loading: 'جارٍ التحميل…', empty: 'لا شيء بعد.',
  growth: 'النمو', dataNav: 'البيانات', teamNav: 'الفريق', adminNav: 'الشركة',
};
const DICTS: Record<Lang, Dict> = { en, fr, ar };

export const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => {} });
export function useT() {
  const { lang } = useContext(LangContext);
  return (k: string) => {
    if (lang === 'en') return en[k] ?? k;
    return DICTS[lang][k] ?? UI[k]?.[lang === 'fr' ? 0 : 1] ?? en[k] ?? k;
  };
}
export const applyDir = (l: Lang) => { document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; };

/** Translate a node only when it is a plain string (business data passed as elements stays as-is). */
export function useTr() {
  const t = useT();
  return <T,>(x: T): T => (typeof x === 'string' ? (t(x) as unknown as T) : x);
}
