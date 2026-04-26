/**
 * ⚠️  CENTRALIZED FILE — Email Templates (1313 lignes)
 * 
 * Source unique HTML/text pour TOUS les emails du système
 * Modifications impact : auth, invoicing, contracts, staff, notifications, etc.
 * Avant modifier : grep -r "emailTemplates\|emailTemplate" src/
 */

import { formatEuro } from './pricingCalculator';

// URLs loaded dynamically from database, with fallbacks
// Cache keyed by tenant DB name to prevent cross-tenant contamination in SaaS mode
const DEFAULT_LOGO_URL = 'https://lespetitsmarmailles.fr/logo-marmailles.jpg';
const DEFAULT_SITE_URL = 'https://lespetitsmarmailles.fr';

interface UrlCacheEntry {
  logo_url: string;
  site_url: string;
  expiresAt: number;
}
const urlCacheByTenant = new Map<string, UrlCacheEntry>();

/** Résoudre la clé de cache du tenant courant (via AsyncLocalStorage si disponible) */
async function getCurrentTenantKey(): Promise<string> {
  try {
    const { tenantDbStorage } = await import('../../config/mongo');
    const tenantDb = tenantDbStorage.getStore();
    if (tenantDb) return tenantDb;
  } catch { /* ignore — non-SaaS mode */ }
  return 'default';
}

/**
 * Get website URLs from database cache (per-tenant in SaaS mode)
 * Uses in-memory cache to avoid excessive DB queries
 */
async function getWebsiteUrls() {
  const now = Date.now();
  const cacheKey = await getCurrentTenantKey();

  const cached = urlCacheByTenant.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { logo_url: cached.logo_url, site_url: cached.site_url };
  }

  try {
    const { getDb } = await import('../../config');
    const db = getDb();
    const result = await db.collection('settings').findOne({ key: 'website' });

    if (result && result.value) {
      const entry: UrlCacheEntry = {
        logo_url: result.value.logo_url || DEFAULT_LOGO_URL,
        site_url: result.value.site_url || DEFAULT_SITE_URL,
        expiresAt: now + 60 * 60 * 1000, // 1 hour
      };
      urlCacheByTenant.set(cacheKey, entry);
      return { logo_url: entry.logo_url, site_url: entry.site_url };
    }
  } catch (err) {
    console.warn('Could not load website URLs from DB, using defaults');
  }
  
  return { logo_url: DEFAULT_LOGO_URL, site_url: DEFAULT_SITE_URL };
}

/**
 * Clear URL cache — only for the current tenant (or all if no tenant context)
 */
export function clearWebsiteUrlCache() {
  getCurrentTenantKey().then(key => {
    urlCacheByTenant.delete(key);
  }).catch(() => urlCacheByTenant.clear());
}

// Required documents list (synchronized with frontend)
export const REQUIRED_DOCUMENTS = [
  { type: 'carnet_sante', name: 'Carnet de santé (vaccins)', required: true, scope: 'child' },
  { type: 'attestation_assurance', name: "Attestation d'assurance", required: true, scope: 'family' },
  { type: 'justificatif_domicile', name: 'Justificatif de domicile', required: true, scope: 'family' },
  { type: 'carte_identite', name: "Carte d'identité parent", required: true, scope: 'family' },
  { type: 'avis_imposition', name: "Avis d'imposition", required: true, scope: 'family' },
  { type: 'certificat_medical', name: 'Certificat médical', required: false, scope: 'child' },
  { type: 'fiche_sanitaire', name: 'Fiche sanitaire de liaison', required: false, scope: 'child' },
  { type: 'mandat_teletransmission', name: 'Mandat de télétransmission', required: false, scope: 'child' },
  { type: 'personnes_autorisees', name: 'Personnes autorisées', required: false, scope: 'child' },
  { type: 'fiche_autorisation', name: 'Fiche d\'autorisation', required: false, scope: 'child' },
];

/**
 * Base email template wrapper with header, footer and styling
 */
export async function wrapEmailTemplate(content: string): Promise<string> {
  const urls = await getWebsiteUrls();
  
  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Les Petits Marmailles</title>
</head>
<body style="margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #faf8f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #faf8f5; padding: 20px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          
          <!-- Header with Logo -->
          <tr>
            <td style="background: linear-gradient(135deg, #e07a5f 0%, #f4a261 100%); padding: 30px; text-align: center;">
              <img src="${urls.logo_url}" alt="Les Petits Marmailles" style="max-width: 120px; height: auto; border-radius: 12px; margin-bottom: 15px;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 700; text-shadow: 1px 1px 2px rgba(0,0,0,0.1);">Les Petits Marmailles</h1>
              <p style="color: rgba(255,255,255,0.9); margin: 8px 0 0 0; font-size: 14px;">Crèche & Micro-crèche</p>
            </td>
          </tr>
          
          <!-- Content -->
          <tr>
            <td style="padding: 40px 30px;">
              ${content}
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="background-color: #f8f5f2; padding: 25px 30px; border-top: 1px solid #e8e0d8;">
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="text-align: center;">
                    <p style="margin: 0 0 10px 0; color: #81807e; font-size: 14px;">
                      🏠 Les Petits Marmailles - Votre partenaire de confiance pour l'éveil de vos enfants
                    </p>
                    <p style="margin: 0; color: #a09e9c; font-size: 12px;">
                      Cet email a été envoyé automatiquement, merci de ne pas y répondre directement.
                    </p>
                    <p style="margin: 10px 0 0 0;">
                      <a href="${urls.site_url}" style="color: #e07a5f; text-decoration: none; font-size: 12px;">Accéder à mon espace parent</a>
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

/**
 * Generate styled info box
 */
export function infoBox(title: string, content: string, color: string = '#e07a5f'): string {
  return `
    <div style="background: linear-gradient(135deg, ${color}15 0%, ${color}08 100%); border-left: 4px solid ${color}; padding: 20px; border-radius: 0 12px 12px 0; margin: 20px 0;">
      <p style="margin: 0 0 8px 0; font-weight: 600; color: #333; font-size: 14px;">${title}</p>
      <div style="color: #555; font-size: 14px; line-height: 1.6;">${content}</div>
    </div>
  `;
}

/**
 * Generate login info box (family code based login)
 * No password shown - users connect via family code challenge
 */
export function loginInfoBox(email: string, familyCode: string): string {
  return `
    <div style="background: linear-gradient(135deg, #3d5a80 0%, #5a7fa8 100%); padding: 25px; border-radius: 12px; margin: 25px 0; color: #ffffff;">
      <p style="margin: 0 0 15px 0; font-weight: 600; font-size: 16px;">🔐 Comment vous connecter ?</p>
      
      <div style="background: rgba(255,255,255,0.1); padding: 15px; border-radius: 8px; margin-bottom: 15px;">
        <p style="margin: 0 0 10px 0; font-size: 14px; color: rgba(255,255,255,0.9);">
          <strong>1.</strong> Rendez-vous sur notre site et cliquez sur "Espace Parent"
        </p>
        <p style="margin: 0 0 10px 0; font-size: 14px; color: rgba(255,255,255,0.9);">
          <strong>2.</strong> Entrez votre code famille : <span style="font-family: 'Courier New', monospace; font-weight: bold; letter-spacing: 4px; font-size: 18px;">${familyCode}</span>
        </p>
        <p style="margin: 0; font-size: 14px; color: rgba(255,255,255,0.9);">
          <strong>3.</strong> Un code de vérification sera envoyé à : <strong>${email}</strong>
        </p>
      </div>
      
      <p style="margin: 0; font-size: 12px; color: rgba(255,255,255,0.7); border-top: 1px solid rgba(255,255,255,0.2); padding-top: 12px;">
        🔒 Connexion sécurisée par vérification email - Aucun mot de passe à retenir !
      </p>
    </div>
  `;
}

/**
 * Generate family code box
 */
export function familyCodeBox(familyCode: string): string {
  return `
    <div style="background: linear-gradient(135deg, #81b29a 0%, #a8d5ba 100%); padding: 25px; border-radius: 12px; margin: 25px 0; text-align: center;">
      <p style="margin: 0 0 10px 0; font-weight: 600; color: #2d5a3d; font-size: 14px;">🏷️ Votre Code Famille</p>
      <p style="margin: 0; font-size: 36px; font-weight: 700; color: #ffffff; letter-spacing: 8px; text-shadow: 2px 2px 4px rgba(0,0,0,0.2);">${familyCode}</p>
      <p style="margin: 12px 0 0 0; font-size: 12px; color: #2d5a3d;">Conservez ce code pour vos démarches administratives</p>
    </div>
  `;
}

/**
 * Generate required documents list
 */
export function requiredDocumentsList(childrenNames: string): string {
  const requiredDocs = REQUIRED_DOCUMENTS.filter(d => d.required);
  const optionalDocs = REQUIRED_DOCUMENTS.filter(d => !d.required);
  
  return `
    <div style="background-color: #fff8e7; border: 1px solid #f5e6c3; padding: 25px; border-radius: 12px; margin: 25px 0;">
      <h3 style="margin: 0 0 15px 0; color: #b8860b; font-size: 16px;">📋 Documents à fournir</h3>
      
      <p style="margin: 0 0 15px 0; color: #666; font-size: 13px;">
        Pour finaliser l'inscription de <strong>${childrenNames}</strong>, veuillez nous transmettre les documents suivants :
      </p>
      
      <p style="margin: 0 0 8px 0; color: #333; font-weight: 600; font-size: 13px;">Documents obligatoires :</p>
      <ul style="margin: 0 0 15px 0; padding-left: 20px; color: #555; font-size: 13px; line-height: 1.8;">
        ${requiredDocs.map(doc => `<li style="margin-bottom: 4px;">✅ ${doc.name} ${doc.scope === 'child' ? '<span style="color: #888; font-size: 11px;">(pour chaque enfant)</span>' : ''}</li>`).join('')}
      </ul>
      
      <p style="margin: 0 0 8px 0; color: #333; font-weight: 600; font-size: 13px;">Documents optionnels :</p>
      <ul style="margin: 0; padding-left: 20px; color: #888; font-size: 13px; line-height: 1.8;">
        ${optionalDocs.map(doc => `<li style="margin-bottom: 4px;">📎 ${doc.name} ${doc.scope === 'child' ? '<span style="font-size: 11px;">(pour chaque enfant)</span>' : ''}</li>`).join('')}
      </ul>
    </div>
  `;
}

/**
 * Generate CTA button
 */
export function ctaButton(text: string, url: string = DEFAULT_SITE_URL): string {
  return `
    <div style="text-align: center; margin: 30px 0;">
      <a href="${url}" style="display: inline-block; background: linear-gradient(135deg, #e07a5f 0%, #f4a261 100%); color: #ffffff; text-decoration: none; padding: 16px 40px; border-radius: 30px; font-weight: 600; font-size: 15px; box-shadow: 0 4px 15px rgba(224, 122, 95, 0.4);">
        ${text}
      </a>
    </div>
  `;
}

/**
 * Email template for tax notice reminder to parents
 * Sent when the parent needs to update their avis d'imposition
 */
export async function taxNoticeReminderEmail(data: {
  requiredYear: number;
}): Promise<string> {
  const { site_url } = await getWebsiteUrls();
  const frontendUrl = process.env.FRONTEND_URL || site_url;
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">⚠️ Action requise</h2>

    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Bonjour,
    </p>

    ${infoBox(
      '📋 Avis d\'imposition à mettre à jour',
      `Pour le calcul de votre tarif de garde et l\'établissement de vos factures,
      nous avons besoin de votre <strong>avis d\'imposition portant sur les revenus de l\'année ${data.requiredYear}</strong>.<br><br>
      <strong style="color: #d97706;">⛔ La facturation est temporairement suspendue tant que cette mise à jour n\'est pas effectuée.</strong>`,
      '#f59e0b'
    )}

    <p style="color: #333; font-size: 15px; font-weight: 600; margin: 25px 0 10px 0;">Comment mettre à jour ?</p>
    <ol style="color: #555; font-size: 14px; line-height: 2; margin: 0 0 25px 0; padding-left: 20px;">
      <li>Connectez-vous à votre espace parent sur l\'application</li>
      <li>Accédez à la section <strong>"Documents"</strong></li>
      <li>Téléversez votre nouvel avis d\'imposition <strong>(revenus ${data.requiredYear})</strong></li>
      <li>Mettez à jour vos informations financières</li>
    </ol>

    ${ctaButton('Accéder à mon espace parent', frontendUrl + '/mon-espace')}

    <p style="color: #888; font-size: 13px; text-align: center; margin-top: 10px;">
      Si vous avez des questions, n\'hésitez pas à nous contacter directement.
    </p>
  `;

  return await wrapEmailTemplate(content);
}

/**
 * Email template for new inscription notification to admins
 */
export async function newInscriptionAdminEmail(data: {
  rep1Name: string;
  rep1Email: string;
  rep1Phone: string;
  rep2Name?: string;
  address: string;
  city: string;
  postalCode: string;
  childrenNames: string;
  childrenCount: number;
}): Promise<string> {
  const { site_url: siteUrl } = await getWebsiteUrls();
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">📬 Nouvelle demande d'inscription</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Une nouvelle demande d'inscription vient d'être soumise. Voici les détails :
    </p>
    
    ${infoBox('👤 Représentant principal', `
      <strong>${data.rep1Name}</strong><br>
      📧 ${data.rep1Email}<br>
      📱 ${data.rep1Phone}
    `, '#3d5a80')}
    
    ${data.rep2Name ? infoBox('👤 Représentant secondaire', `<strong>${data.rep2Name}</strong>`, '#81b29a') : ''}
    
    ${infoBox('📍 Adresse', `${data.address}<br>${data.postalCode} ${data.city}`, '#f4a261')}
    
    ${infoBox('👶 Enfant(s)', `<strong>${data.childrenNames}</strong><br>Nombre d'enfants : ${data.childrenCount}`, '#e07a5f')}
    
    ${ctaButton('Voir la demande', siteUrl + '/inscriptions')}
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email template for approved inscription to representant (parent)
 */
export async function approvedInscriptionRepresentantEmail(data: {
  representantFirstName: string;
  representantEmail: string;
  childrenNames: string;
  familyCode: string;
  isSecondRepresentant?: boolean;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">
      🎉 ${data.isSecondRepresentant ? 'Inscription confirmée' : 'Bienvenue dans notre famille !'}
    </h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.representantFirstName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      ${data.isSecondRepresentant 
        ? `Nous avons le plaisir de vous confirmer que l'inscription de <strong>${data.childrenNames}</strong> a été approuvée. En tant que représentant légal, vous disposez également d'un accès à l'espace parent.`
        : `Excellente nouvelle ! La demande d'inscription pour <strong>${data.childrenNames}</strong> a été approuvée par notre équipe. Bienvenue chez Les Petits Marmailles !`
      }
    </p>
    
    ${familyCodeBox(data.familyCode)}
    
    ${loginInfoBox(data.representantEmail, data.familyCode)}
    
    ${requiredDocumentsList(data.childrenNames)}
    
    ${infoBox('📤 Comment envoyer vos documents ?', `
      Connectez-vous à votre <strong>espace parent</strong> pour téléverser facilement tous vos documents. 
      Notre équipe les validera dans les plus brefs délais.<br><br>
      <em>Vous recevrez une notification dès que vos documents auront été vérifiés.</em>
    `, '#81b29a')}
    
    ${ctaButton('Accéder à mon espace parent')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Une question ? Notre équipe reste à votre disposition pour vous accompagner.
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email template for rejected inscription
 */
export async function rejectedInscriptionEmail(data: {
  representantFirstName: string;
  childrenNames: string;
  reason?: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">📋 Concernant votre demande d'inscription</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Cher(e) <strong>${data.representantFirstName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Nous vous remercions de l'intérêt que vous portez à notre établissement. Après examen attentif de votre dossier 
      pour <strong>${data.childrenNames}</strong>, nous sommes au regret de vous informer que nous ne sommes pas en mesure 
      de donner une suite favorable à votre demande.
    </p>
    
    ${data.reason ? infoBox('📝 Motif', data.reason, '#c9ada7') : ''}
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin: 25px 0;">
      N'hésitez pas à nous contacter si vous souhaitez obtenir plus d'informations ou soumettre une nouvelle demande ultérieurement.
    </p>
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Nous vous souhaitons bonne continuation dans vos recherches.
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email template for login challenge code
 */
export async function loginChallengeEmail(data: {
  userName: string;
  challengeCode: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">🔐 Code de connexion</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.userName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Vous avez demandé à vous connecter à votre espace parent Les Petits Marmailles.
    </p>
    
    <div style="background: linear-gradient(135deg, #3d5a80 0%, #5a7fa8 100%); padding: 30px; border-radius: 12px; margin: 25px 0; text-align: center;">
      <p style="margin: 0 0 15px 0; font-weight: 600; color: rgba(255,255,255,0.9); font-size: 14px;">Votre code de vérification</p>
      <p style="margin: 0; font-size: 42px; font-weight: 700; color: #ffffff; letter-spacing: 12px; font-family: 'Courier New', monospace; text-shadow: 2px 2px 4px rgba(0,0,0,0.3);">${data.challengeCode}</p>
      <p style="margin: 15px 0 0 0; font-size: 12px; color: rgba(255,255,255,0.7);">⏱️ Ce code expire dans 10 minutes</p>
    </div>
    
    ${infoBox('⚠️ Sécurité', `
      Si vous n'avez pas demandé ce code, vous pouvez ignorer cet email. 
      Votre compte reste sécurisé.
    `, '#f4a261')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Ne partagez jamais ce code avec qui que ce soit.
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email template for message notifications
 */
export async function messageNotificationEmail(data: {
  recipientName: string;
  senderName: string;
  subject: string;
  preview: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">💬 Nouveau message</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.recipientName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Vous avez reçu un nouveau message de <strong>${data.senderName}</strong>.
    </p>
    
    ${infoBox(`📩 ${data.subject}`, `
      <em style="color: #888;">"${data.preview}${data.preview.length > 150 ? '...' : ''}"</em>
    `, '#3d5a80')}
    
    ${ctaButton('Voir le message')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Connectez-vous à votre espace pour répondre à ce message.
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email sent when parent requests data export (RGPD Article 15)
 */
export async function rgpdExportRequestEmail(data: { recipientName: string; requestId: string; requestDate: string }) {
  const content = `
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.recipientName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Nous avons bien enregistré votre demande d'accès à vos données personnelles (droit d'accès - Article 15 du RGPD).
    </p>
    
    ${infoBox('📋 Demande d\'accès enregistrée', `
      <strong>Numéro de demande:</strong> ${data.requestId}<br/>
      <strong>Date:</strong> ${data.requestDate}<br/><br/>
      <em style="color: #888;">Nous traiterons votre demande dans un délai de 30 jours.</em>
    `, '#3d5a80')}
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Que se passe-t-il maintenant ?</h3>
    
    <ol style="color: #666; font-size: 14px; line-height: 1.8;">
      <li style="margin-bottom: 12px;"><strong>Traitement:</strong> Notre équipe va compiler toutes vos données personnelles stockées dans nos systèmes.</li>
      <li style="margin-bottom: 12px;"><strong>Préparation:</strong> Les données seront préparées dans un format structuré et couramment utilisé.</li>
      <li style="margin-bottom: 12px;"><strong>Notification:</strong> Vous recevrez un email de confirmation dès que vos données seront prêtes à télécharger.</li>
    </ol>
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Quelles données seront incluses ?</h3>
    
    <p style="color: #666; font-size: 14px; line-height: 1.8; margin-bottom: 15px;">
      Votre dossier comprendra:
    </p>
    
    <ul style="color: #666; font-size: 14px; line-height: 1.8; margin-left: 20px;">
      <li>Informations personnelles (profil, coordonnées)</li>
      <li>Informations de vos enfants</li>
      <li>Contrats et plannings</li>
      <li>Documents fournis</li>
      <li>Historique de présences et absences</li>
      <li>Factures et paiements</li>
      <li>Communications avec la crèche</li>
    </ul>
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Si vous avez des questions concernant votre demande, n'hésitez pas à nous contacter.<br/>
      <strong>Référence:</strong> ${data.requestId}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email sent when RGPD export is ready for download
 */
export async function rgpdExportReadyEmail(data: { recipientName: string; requestId: string; downloadUrl: string; expiresAt: string }) {
  const content = `
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.recipientName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Votre demande d'accès à vos données (demande n°${data.requestId}) a été traitée avec succès !
    </p>
    
    ${infoBox('✅ Vos données sont prêtes', `
      <strong>Statut:</strong> Prêt pour téléchargement<br/>
      <strong>Expiration du lien:</strong> ${data.expiresAt}<br/><br/>
      <em style="color: #888;">Téléchargez vos données avant la date d'expiration.</em>
    `, '#10b981')}
    
    ${ctaButton('Télécharger vos données')}
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Important</h3>
    
    <ul style="color: #666; font-size: 14px; line-height: 1.8; margin-left: 20px;">
      <li style="margin-bottom: 10px;"><strong>Lien sécurisé:</strong> Ce lien de téléchargement est personnel et sécurisé. Ne le partagez pas.</li>
      <li style="margin-bottom: 10px;"><strong>Durée de validité:</strong> Le lien expire le <strong>${data.expiresAt}</strong>. Téléchargez vos données avant cette date.</li>
      <li style="margin-bottom: 10px;"><strong>Format:</strong> Vos données sont fournies au format JSON, facilement lisible et importable.</li>
    </ul>
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Si le lien ne fonctionne pas, veuillez contacter notre support.<br/>
      <strong>Référence:</strong> ${data.requestId}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email sent when parent requests data deletion (RGPD Article 17)
 */
export async function rgpdDeletionRequestEmail(data: { recipientName: string; requestId: string; requestDate: string }) {
  const content = `
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.recipientName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Nous avons bien enregistré votre demande de suppression de vos données personnelles (droit à l'oubli - Article 17 du RGPD).
    </p>
    
    ${infoBox('🗑️ Demande de suppression enregistrée', `
      <strong>Numéro de demande:</strong> ${data.requestId}<br/>
      <strong>Date:</strong> ${data.requestDate}<br/><br/>
      <em style="color: #888;">Votre demande est actuellement examinée par notre équipe.</em>
    `, '#ef4444')}
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Que se passe-t-il maintenant ?</h3>
    
    <ol style="color: #666; font-size: 14px; line-height: 1.8;">
      <li style="margin-bottom: 12px;"><strong>Examen:</strong> Notre équipe va examiner votre demande et vérifier les obligations légales.</li>
      <li style="margin-bottom: 12px;"><strong>Traitement:</strong> Si votre demande est approuvée, nous procéderons à la suppression de toutes vos données.</li>
      <li style="margin-bottom: 12px;"><strong>Confirmation:</strong> Vous recevrez un email de confirmation une fois la suppression effectuée.</li>
    </ol>
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Délai de traitement</h3>
    
    <p style="color: #666; font-size: 14px; line-height: 1.8; margin-bottom: 15px;">
      Conformément au RGPD, nous traiterons votre demande <strong>dans un délai maximum de 30 jours</strong>.
    </p>
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Implications de la suppression</h3>
    
    <ul style="color: #666; font-size: 14px; line-height: 1.8; margin-left: 20px;">
      <li style="margin-bottom: 10px;">Toutes vos données personnelles seront supprimées</li>
      <li style="margin-bottom: 10px;">Vous n'aurez plus accès à votre compte</li>
      <li style="margin-bottom: 10px;">Toutes les informations concernant vos enfants seront supprimées</li>
      <li style="margin-bottom: 10px;">Vos contrats seront archivés (obligation légale)</li>
      <li style="margin-bottom: 10px;">Nous pourrons conserver certaines données pour des raisons légales (comptabilité, etc.)</li>
    </ul>
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Cette action est irréversible. Si vous avez des questions, veuillez nous contacter immédiatement.<br/>
      <strong>Référence:</strong> ${data.requestId}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email sent when data deletion is completed
 */
export async function rgpdDeletionCompletedEmail(data: { recipientName: string; requestId: string; completedDate: string }) {
  const content = `
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.recipientName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Votre demande de suppression de données (demande n°${data.requestId}) a été approuvée et exécutée.
    </p>
    
    ${infoBox('✅ Suppression effectuée', `
      <strong>Statut:</strong> Complété<br/>
      <strong>Date d'exécution:</strong> ${data.completedDate}<br/><br/>
      <em style="color: #888;">Toutes vos données ont été supprimées conformément à votre demande.</em>
    `, '#10b981')}
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Confirmations</h3>
    
    <ul style="color: #666; font-size: 14px; line-height: 1.8; margin-left: 20px;">
      <li style="margin-bottom: 10px;"><strong>✓</strong> Données personnelles supprimées</li>
      <li style="margin-bottom: 10px;"><strong>✓</strong> Informations des enfants supprimées</li>
      <li style="margin-bottom: 10px;"><strong>✓</strong> Documents supprimés</li>
      <li style="margin-bottom: 10px;"><strong>✓</strong> Historique de présence supprimé</li>
      <li style="margin-bottom: 10px;"><strong>✓</strong> Tous les accès révoqués</li>
    </ul>
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Vos données personnelles ont été complètement supprimées de nos systèmes.<br/>
      <strong>Référence:</strong> ${data.requestId}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email sent when deletion request is rejected
 */
export async function rgpdDeletionRejectedEmail(data: { recipientName: string; requestId: string; reason: string }) {
  const content = `
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.recipientName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Votre demande de suppression de données (demande n°${data.requestId}) n'a pas pu être approuvée pour la raison suivante:
    </p>
    
    ${infoBox('⚠️ Demande non approuvée', `
      <strong>Raison:</strong> ${data.reason}
    `, '#f59e0b')}
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Prochaines étapes</h3>
    
    <p style="color: #666; font-size: 14px; line-height: 1.8; margin-bottom: 15px;">
      Si vous pensez que votre demande devrait être approuvée ou si vous avez des questions, n'hésitez pas à nous contacter.
      Nous serons heureux de discuter avec vous et de trouver une solution.
    </p>
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      <strong>Référence:</strong> ${data.requestId}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

// ═══════════════════════════════════════════════════════════════
// PASSWORD RESET & WELCOME EMPLOYEE EMAILS
// ═══════════════════════════════════════════════════════════════

/**
 * Email sent when a user requests a password reset ("Mot de passe oublié")
 * NEVER sends the actual password - only a secure link
 */
export async function resetPasswordEmail(data: {
  userName: string;
  resetUrl: string;
  expiresIn: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">🔐 Réinitialisation de votre mot de passe</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.userName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Vous avez demandé à réinitialiser votre mot de passe pour votre compte Les Petits Marmailles.
    </p>
    
    ${infoBox('⏱️ Lien valide pendant ' + data.expiresIn, `
      Cliquez sur le bouton ci-dessous pour créer un nouveau mot de passe.<br/>
      <em style="color: #888;">Ce lien est à usage unique et expire dans ${data.expiresIn}.</em>
    `, '#3d5a80')}
    
    ${ctaButton('Créer un nouveau mot de passe', data.resetUrl)}
    
    <div style="background: #fff3cd; border: 1px solid #ffc107; border-radius: 12px; padding: 20px; margin: 25px 0;">
      <p style="margin: 0 0 8px 0; font-weight: 600; color: #856404; font-size: 14px;">⚠️ Sécurité</p>
      <ul style="margin: 0; padding-left: 20px; color: #856404; font-size: 13px; line-height: 1.8;">
        <li>Si vous n'avez pas fait cette demande, ignorez cet email</li>
        <li>Ne partagez jamais ce lien avec qui que ce soit</li>
        <li>Votre mot de passe actuel reste inchangé tant que vous n'en créez pas un nouveau</li>
      </ul>
    </div>
    
    <p style="color: #888; font-size: 12px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Si le bouton ne fonctionne pas, copiez et collez ce lien dans votre navigateur :<br/>
      <a href="${data.resetUrl}" style="color: #e07a5f; word-break: break-all; font-size: 11px;">${data.resetUrl}</a>
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Welcome email for new employees - with password creation link
 * NEVER sends a password - sends a secure link to create one
 */
export async function welcomeEmployeeEmail(data: {
  employeeName: string;
  position: string;
  resetUrl: string;
  expiresIn: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">🎉 Bienvenue chez Les Petits Marmailles !</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.employeeName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Nous sommes ravis de vous accueillir dans notre équipe ! Votre compte employé a été créé suite à votre contrat 
      en tant que <strong>${data.position}</strong>.
    </p>
    
    ${infoBox('👤 Votre espace personnel', `
      Un espace personnel vous attend sur notre plateforme. Vous y trouverez :<br/><br/>
      <strong>📋</strong> Vos documents de travail<br/>
      <strong>📅</strong> Votre planning<br/>
      <strong>💬</strong> La messagerie interne<br/>
      <strong>📊</strong> Vos informations contractuelles
    `, '#81b29a')}
    
    <div style="background: linear-gradient(135deg, #6366f1 0%, #818cf8 100%); padding: 30px; border-radius: 12px; margin: 25px 0; text-align: center;">
      <p style="margin: 0 0 15px 0; font-weight: 600; color: rgba(255,255,255,0.9); font-size: 16px;">
        🔐 Créez votre mot de passe
      </p>
      <p style="margin: 0 0 20px 0; color: rgba(255,255,255,0.8); font-size: 14px;">
        Pour accéder à votre espace, vous devez d'abord créer un mot de passe sécurisé.
      </p>
      <a href="${data.resetUrl}" style="display: inline-block; background: #ffffff; color: #6366f1; text-decoration: none; padding: 14px 36px; border-radius: 30px; font-weight: 600; font-size: 15px; box-shadow: 0 4px 15px rgba(0,0,0,0.2);">
        Créer mon mot de passe →
      </a>
      <p style="margin: 15px 0 0 0; font-size: 12px; color: rgba(255,255,255,0.7);">
        ⏱️ Ce lien est valide pendant ${data.expiresIn}
      </p>
    </div>
    
    ${infoBox('📋 Exigences du mot de passe', `
      <ul style="margin: 0; padding-left: 16px; font-size: 13px; line-height: 1.8;">
        <li>Minimum <strong>12 caractères</strong></li>
        <li>Au moins une <strong>majuscule</strong> et une <strong>minuscule</strong></li>
        <li>Au moins un <strong>chiffre</strong></li>
        <li>Au moins un <strong>caractère spécial</strong> (!@#$...)</li>
      </ul>
    `, '#f4a261')}
    
    <p style="color: #888; font-size: 12px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Si le bouton ne fonctionne pas, copiez et collez ce lien dans votre navigateur :<br/>
      <a href="${data.resetUrl}" style="color: #e07a5f; word-break: break-all; font-size: 11px;">${data.resetUrl}</a>
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

// ─── ALERTE ACTIVITÉ SUSPECTE ─────────────────────────────────────────────────

interface SuspiciousAlertEmailData {
  total_alerts: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  top_alerts: Array<{
    severity: string;
    category: string;
    user_name: string;
    title: string;
    description: string;
    count: number;
  }>;
  risky_users: Array<{
    user_name: string;
    user_role: string;
    risk_score: number;
    risk_level: string;
    total_decryptions: number;
    total_actions: number;
  }>;
  analysis_window: {
    start: Date;
    end: Date;
    hours: number;
  };
  dashboard_url?: string;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#dc2626',
  high: '#ea580c',
  medium: '#d97706',
  low: '#2563eb',
};

const SEVERITY_ICONS: Record<string, string> = {
  critical: '🔴',
  high: '🟠',
  medium: '🟡',
  low: '🔵',
};

const CATEGORY_LABELS: Record<string, string> = {
  excessive_decryption: '🔓 Déchiffrements excessifs',
  mass_data_access: '📊 Accès massif aux données',
  off_hours_activity: '🌙 Activité hors horaires',
  bulk_operations: '💥 Opérations en masse',
  repeated_errors: '⚠️ Erreurs répétées',
  unusual_volume: '📈 Volume inhabituel',
  sensitive_resource_access: '🛡️ Accès données sensibles',
  rapid_fire_actions: '⚡ Actions rapides (bot)',
};

/**
 * Email template for suspicious activity alerts
 * Sent to admin/direction when critical or high alerts are detected
 */
export async function suspiciousActivityAlertEmail(data: SuspiciousAlertEmailData): Promise<string> {
  const formatDate = (d: Date) => new Date(d).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });

  const severityBadge = (sev: string) => `
    <span style="display: inline-block; background: ${SEVERITY_COLORS[sev] || '#888'}; color: #fff; padding: 2px 10px; border-radius: 12px; font-size: 11px; font-weight: 600; text-transform: uppercase;">
      ${SEVERITY_ICONS[sev] || ''} ${sev}
    </span>
  `;

  const riskBadge = (level: string, score: number) => {
    const colors: Record<string, string> = { critical: '#dc2626', high: '#ea580c', elevated: '#d97706', normal: '#16a34a' };
    return `<span style="display: inline-block; background: ${colors[level] || '#888'}; color: #fff; padding: 2px 10px; border-radius: 12px; font-size: 11px; font-weight: 600;">${score}/100</span>`;
  };

  // Alert summary header
  const urgencyColor = data.critical_count > 0 ? '#dc2626' : '#ea580c';
  const urgencyLabel = data.critical_count > 0 ? '🚨 ALERTE CRITIQUE' : '⚠️ ALERTE SÉCURITÉ';

  // Build alerts table
  const alertRows = data.top_alerts.slice(0, 10).map(a => `
    <tr>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0;">${severityBadge(a.severity)}</td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0; font-size: 13px; color: #333;">
        <strong>${CATEGORY_LABELS[a.category] || a.category}</strong><br/>
        <span style="color: #666; font-size: 12px;">${a.title}</span>
      </td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0; font-size: 13px; color: #555;">${a.user_name}</td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0; font-size: 13px; font-weight: 600; color: ${SEVERITY_COLORS[a.severity]};">${a.count}</td>
    </tr>
  `).join('');

  // Build risky users table
  const userRows = data.risky_users.slice(0, 5).map(u => `
    <tr>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0; font-size: 13px;">
        <strong>${u.user_name}</strong><br/>
        <span style="color: #888; font-size: 11px;">${u.user_role}</span>
      </td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0;">${riskBadge(u.risk_level, u.risk_score)}</td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0; font-size: 13px; text-align: center;">${u.total_decryptions}</td>
      <td style="padding: 10px 12px; border-bottom: 1px solid #f0f0f0; font-size: 13px; text-align: center;">${u.total_actions}</td>
    </tr>
  `).join('');

  const content = `
    <!-- Urgency Banner -->
    <div style="background: ${urgencyColor}; color: #fff; padding: 20px; border-radius: 12px; text-align: center; margin-bottom: 25px;">
      <p style="margin: 0; font-size: 20px; font-weight: 700;">${urgencyLabel}</p>
      <p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.9;">
        ${data.total_alerts} activité(s) suspecte(s) détectée(s) sur les ${data.analysis_window.hours} dernières heures
      </p>
    </div>

    <!-- Summary Stats -->
    <div style="display: flex; gap: 10px; margin-bottom: 25px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="background: #fef2f2; border-radius: 8px; padding: 15px; text-align: center; width: 25%;">
            <p style="margin: 0; font-size: 24px; font-weight: 700; color: #dc2626;">${data.critical_count}</p>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #dc2626; text-transform: uppercase;">Critiques</p>
          </td>
          <td style="width: 8px;"></td>
          <td style="background: #fff7ed; border-radius: 8px; padding: 15px; text-align: center; width: 25%;">
            <p style="margin: 0; font-size: 24px; font-weight: 700; color: #ea580c;">${data.high_count}</p>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #ea580c; text-transform: uppercase;">Hautes</p>
          </td>
          <td style="width: 8px;"></td>
          <td style="background: #fffbeb; border-radius: 8px; padding: 15px; text-align: center; width: 25%;">
            <p style="margin: 0; font-size: 24px; font-weight: 700; color: #d97706;">${data.medium_count}</p>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #d97706; text-transform: uppercase;">Moyennes</p>
          </td>
          <td style="width: 8px;"></td>
          <td style="background: #eff6ff; border-radius: 8px; padding: 15px; text-align: center; width: 25%;">
            <p style="margin: 0; font-size: 24px; font-weight: 700; color: #2563eb;">${data.low_count}</p>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #2563eb; text-transform: uppercase;">Basses</p>
          </td>
        </tr>
      </table>
    </div>

    <!-- Alerts Detail -->
    ${data.top_alerts.length > 0 ? `
    ${infoBox('🔍 Détail des alertes', `
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
        <thead>
          <tr style="background: #f8f5f2;">
            <th style="padding: 8px 12px; text-align: left; font-size: 11px; color: #888; text-transform: uppercase;">Sévérité</th>
            <th style="padding: 8px 12px; text-align: left; font-size: 11px; color: #888; text-transform: uppercase;">Catégorie</th>
            <th style="padding: 8px 12px; text-align: left; font-size: 11px; color: #888; text-transform: uppercase;">Utilisateur</th>
            <th style="padding: 8px 12px; text-align: left; font-size: 11px; color: #888; text-transform: uppercase;">Nb</th>
          </tr>
        </thead>
        <tbody>
          ${alertRows}
        </tbody>
      </table>
    `, urgencyColor)}
    ` : ''}

    <!-- Risky Users -->
    ${data.risky_users.length > 0 ? `
    ${infoBox('👤 Utilisateurs à risque', `
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
        <thead>
          <tr style="background: #f8f5f2;">
            <th style="padding: 8px 12px; text-align: left; font-size: 11px; color: #888; text-transform: uppercase;">Utilisateur</th>
            <th style="padding: 8px 12px; text-align: left; font-size: 11px; color: #888; text-transform: uppercase;">Risque</th>
            <th style="padding: 8px 12px; text-align: center; font-size: 11px; color: #888; text-transform: uppercase;">Déchiff.</th>
            <th style="padding: 8px 12px; text-align: center; font-size: 11px; color: #888; text-transform: uppercase;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${userRows}
        </tbody>
      </table>
    `, '#7c3aed')}
    ` : ''}

    <!-- Time Window -->
    <p style="color: #888; font-size: 12px; margin-top: 25px; text-align: center;">
      📅 Fenêtre d'analyse : ${formatDate(data.analysis_window.start)} → ${formatDate(data.analysis_window.end)}
    </p>

    <!-- CTA Button -->
    ${data.dashboard_url ? `
    <div style="text-align: center; margin: 25px 0 10px 0;">
      <a href="${data.dashboard_url}" style="display: inline-block; background: linear-gradient(135deg, ${urgencyColor} 0%, #7c3aed 100%); color: #fff; text-decoration: none; padding: 14px 36px; border-radius: 30px; font-weight: 600; font-size: 15px; box-shadow: 0 4px 15px rgba(0,0,0,0.2);">
        Voir le tableau de bord sécurité →
      </a>
    </div>
    ` : ''}

    <p style="color: #999; font-size: 11px; line-height: 1.6; margin-top: 20px; text-align: center; border-top: 1px solid #eee; padding-top: 15px;">
      🔒 Cet email est envoyé automatiquement par le système de surveillance des activités.<br/>
      Si ces activités sont légitimes, aucune action n'est requise.
    </p>
  `;

  return await wrapEmailTemplate(content);
}

/**
 * Email sent to parent when their family code is regenerated
 */
export async function familyCodeRegeneratedEmail(data: {
  recipientName: string;
  familyCode: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">🔄 Votre code famille a été régénéré</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.recipientName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Votre code famille a été régénéré pour des raisons de sécurité. Veuillez utiliser le nouveau code fourni ci-dessous pour accéder à votre espace.
    </p>
    
    ${familyCodeBox(data.familyCode)}
    
    ${infoBox('⚠️ Important', `
      <ul style="margin: 10px 0; padding-left: 20px; color: #666;">
        <li style="margin: 8px 0;">Ce code remplace le précédent</li>
        <li style="margin: 8px 0;">Partagez-le uniquement avec les personnes autorisées</li>
        <li style="margin: 8px 0;">Conservez ce email en lieu sûr</li>
      </ul>
    `, '#e07a5f')}
    
    ${ctaButton('Accéder à mon espace')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Si vous n'avez pas demandé cette action, veuillez contacter notre équipe au plus tôt.
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

// ═══════════════════════════════════════════════════════════════
// PAJE / CMG UPDATE NOTIFICATIONS
// ═══════════════════════════════════════════════════════════════

/**
 * Email sent to admins when PAJE rates need to be updated
 */
export async function pajeUpdateAdminEmail(data: {
  year: number;
  message: string;
  structureName: string;
  cafUrl: string;
  servicePublicUrl: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">🔔 Mise à jour des barèmes PAJE ${data.year}</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Une mise à jour des barèmes PAJE a été détectée et nécessite votre attention.
    </p>
    
    ${infoBox('⚠️ Action requise', data.message, '#f59e0b')}
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Comment mettre à jour ?</h3>
    
    <ol style="color: #666; font-size: 14px; line-height: 1.8;">
      <li style="margin-bottom: 12px;">Consultez les nouveaux barèmes sur les sources officielles ci-dessous</li>
      <li style="margin-bottom: 12px;">Connectez-vous à l'administration de la crèche</li>
      <li style="margin-bottom: 12px;">Allez dans <strong>Paramètres → Configuration PAJE</strong></li>
      <li style="margin-bottom: 12px;">Créez ou mettez à jour la configuration ${data.year}</li>
      <li style="margin-bottom: 12px;">Activez la nouvelle configuration</li>
    </ol>
    
    ${infoBox('📚 Ressources officielles', `
      <ul style="margin: 0; padding-left: 16px; font-size: 13px; line-height: 1.8;">
        <li><a href="${data.cafUrl}" style="color: #e07a5f;">CAF - Complément de libre choix du mode de garde</a></li>
        <li><a href="${data.servicePublicUrl}" style="color: #e07a5f;">Service-Public.fr - CMG Micro-crèche</a></li>
      </ul>
    `, '#3d5a80')}
    
    ${ctaButton('Accéder à l\'administration')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Ce message a été envoyé automatiquement par le système de gestion de ${data.structureName}.
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email sent to parents when PAJE rates have changed
 */
export async function pajeChangeParentEmail(data: {
  year: number;
  structureName: string;
  structureAddress: string;
  structurePhone: string;
  structureEmail: string;
  cafUrl: string;
  servicePublicUrl: string;
}): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">📋 Information importante</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Chers parents,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Nous vous informons que les <strong>barèmes PAJE (Prestation d'Accueil du Jeune Enfant)</strong> 
      ont été mis à jour pour l'année ${data.year} conformément aux nouvelles dispositions de la CAF.
    </p>
    
    ${infoBox('💡 Qu\'est-ce que ça signifie pour vous ?', `
      Les conditions de ressources et les montants d'aide CMG (Complément de libre choix du Mode de Garde) 
      peuvent avoir évolué. Cela peut impacter le montant de votre reste à charge mensuel.
    `, '#2563eb')}
    
    <h3 style="color: #333; font-size: 16px; margin-top: 30px; margin-bottom: 15px;">Prochaines étapes</h3>
    
    <ul style="color: #666; font-size: 14px; line-height: 1.8; margin-left: 20px;">
      <li style="margin-bottom: 10px;">Connectez-vous à votre espace parent pour consulter votre nouveau tarif</li>
      <li style="margin-bottom: 10px;">Le simulateur de tarification a été mis à jour avec les nouveaux barèmes</li>
      <li style="margin-bottom: 10px;">N'hésitez pas à nous contacter pour toute question</li>
    </ul>
    
    ${infoBox('📚 Ressources', `
      Pour plus d'informations sur le CMG et la PAJE, consultez :<br/><br/>
      <a href="${data.cafUrl}" style="color: #e07a5f;">Le site de la CAF</a><br/>
      <a href="${data.servicePublicUrl}" style="color: #e07a5f;">Service-Public.fr - CMG Micro-crèche</a>
    `, '#81b29a')}
    
    ${ctaButton('Accéder à mon espace parent')}
    
    <p style="color: #666; font-size: 14px; line-height: 1.6; margin-top: 25px;">
      Bien cordialement,<br/>
      L'équipe ${data.structureName}
    </p>
    
    <p style="color: #888; font-size: 12px; line-height: 1.6; margin-top: 20px; text-align: center;">
      ${data.structureAddress}<br/>
      ${data.structurePhone} - ${data.structureEmail}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

// ============================================================================
// INVOICE EMAIL TEMPLATES
// ============================================================================

export interface InvoiceEmailData {
  parentName: string;
  childName: string;
  invoiceNumber: string;
  invoiceDate: string;
  periodStart: string;
  periodEnd: string;
  totalAmount: number;
  dueDate?: string;
  structureName: string;
  structureEmail?: string;
  structurePhone?: string;
}

/**
 * Format currency for emails — source : pricingCalculator.formatEuro
 */
const formatCurrencyEmail = (amount: number) => formatEuro(amount);

/**
 * Email template for sending a new invoice (devis / quote)
 */
export async function invoiceQuoteEmail(data: InvoiceEmailData): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">📄 Votre devis</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.parentName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Veuillez trouver ci-joint le devis pour l'accueil de <strong>${data.childName}</strong> 
      pour la période du ${data.periodStart} au ${data.periodEnd}.
    </p>
    
    ${infoBox('📋 Détails du devis', `
      <strong>Numéro :</strong> ${data.invoiceNumber}<br>
      <strong>Date :</strong> ${data.invoiceDate}<br>
      <strong>Période :</strong> du ${data.periodStart} au ${data.periodEnd}
    `, '#3d5a80')}
    
    <div style="background: linear-gradient(135deg, #e07a5f 0%, #f4a261 100%); padding: 25px; border-radius: 12px; margin: 25px 0; text-align: center;">
      <p style="margin: 0 0 8px 0; font-weight: 500; color: rgba(255,255,255,0.9); font-size: 14px;">Montant total</p>
      <p style="margin: 0; font-size: 32px; font-weight: 700; color: #ffffff;">${formatCurrencyEmail(data.totalAmount)}</p>
    </div>
    
    <p style="color: #666; font-size: 14px; line-height: 1.6; margin-bottom: 25px;">
      📎 <strong>Le devis complet est joint à cet email en PDF.</strong>
    </p>
    
    ${ctaButton('Accéder à mon espace parent')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Pour toute question, n'hésitez pas à nous contacter.<br>
      ${data.structureEmail ? `📧 ${data.structureEmail}` : ''}
      ${data.structurePhone ? ` | 📞 ${data.structurePhone}` : ''}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email template for payment request (facture envoyée)
 */
export async function invoicePaymentRequestEmail(data: InvoiceEmailData): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">🧾 Facture à régler</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.parentName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Veuillez trouver ci-joint votre facture pour l'accueil de <strong>${data.childName}</strong> 
      pour la période du ${data.periodStart} au ${data.periodEnd}.
    </p>
    
    ${infoBox('📋 Détails de la facture', `
      <strong>Numéro :</strong> ${data.invoiceNumber}<br>
      <strong>Date d'émission :</strong> ${data.invoiceDate}<br>
      <strong>Période :</strong> du ${data.periodStart} au ${data.periodEnd}<br>
      ${data.dueDate ? `<strong>Date d'échéance :</strong> ${data.dueDate}` : ''}
    `, '#3d5a80')}
    
    <div style="background: linear-gradient(135deg, #e07a5f 0%, #f4a261 100%); padding: 25px; border-radius: 12px; margin: 25px 0; text-align: center;">
      <p style="margin: 0 0 8px 0; font-weight: 500; color: rgba(255,255,255,0.9); font-size: 14px;">Montant à régler</p>
      <p style="margin: 0; font-size: 32px; font-weight: 700; color: #ffffff;">${formatCurrencyEmail(data.totalAmount)}</p>
    </div>
    
    ${infoBox('💳 Modalités de paiement', `
      Le règlement peut être effectué par :<br><br>
      • Virement bancaire (RIB disponible dans votre espace parent)<br>
      • Chèque à l'ordre de ${data.structureName}<br>
      • Prélèvement automatique (si activé)
    `, '#81b29a')}
    
    <p style="color: #666; font-size: 14px; line-height: 1.6; margin-bottom: 25px;">
      📎 <strong>La facture complète est jointe à cet email en PDF.</strong>
    </p>
    
    ${ctaButton('Voir mes factures')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Pour toute question concernant cette facture, contactez-nous.<br>
      ${data.structureEmail ? `📧 ${data.structureEmail}` : ''}
      ${data.structurePhone ? ` | 📞 ${data.structurePhone}` : ''}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email template for invoice reminder
 */
export async function invoiceReminderEmail(data: InvoiceEmailData & { daysOverdue?: number }): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">⏰ Rappel de facture</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.parentName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Nous nous permettons de vous rappeler que votre facture pour l'accueil de 
      <strong>${data.childName}</strong> reste en attente de règlement.
    </p>
    
    ${infoBox('⚠️ Facture en attente', `
      <strong>Numéro :</strong> ${data.invoiceNumber}<br>
      <strong>Date d'émission :</strong> ${data.invoiceDate}<br>
      <strong>Période :</strong> du ${data.periodStart} au ${data.periodEnd}<br>
      ${data.dueDate ? `<strong>Échéance :</strong> ${data.dueDate}` : ''}
      ${data.daysOverdue ? `<br><span style="color: #ef4444;"><strong>Retard :</strong> ${data.daysOverdue} jour(s)</span>` : ''}
    `, '#f59e0b')}
    
    <div style="background: linear-gradient(135deg, #ef4444 0%, #f87171 100%); padding: 25px; border-radius: 12px; margin: 25px 0; text-align: center;">
      <p style="margin: 0 0 8px 0; font-weight: 500; color: rgba(255,255,255,0.9); font-size: 14px;">Montant dû</p>
      <p style="margin: 0; font-size: 32px; font-weight: 700; color: #ffffff;">${formatCurrencyEmail(data.totalAmount)}</p>
    </div>
    
    <p style="color: #666; font-size: 14px; line-height: 1.6; margin-bottom: 25px;">
      Si vous avez déjà effectué le règlement, merci de ne pas tenir compte de ce rappel. 
      En cas de difficulté, n'hésitez pas à nous contacter pour trouver une solution ensemble.
    </p>
    
    <p style="color: #666; font-size: 14px; line-height: 1.6; margin-bottom: 25px;">
      📎 <strong>La facture est jointe à cet email en PDF.</strong>
    </p>
    
    ${ctaButton('Régler ma facture')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Cordialement,<br>
      L'équipe ${data.structureName}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

/**
 * Email template for paid invoice confirmation
 */
export async function invoicePaidConfirmationEmail(data: InvoiceEmailData & { paidDate: string }): Promise<string> {
  const content = `
    <h2 style="margin: 0 0 20px 0; color: #333; font-size: 24px;">✅ Paiement reçu</h2>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
      Bonjour <strong>${data.parentName}</strong>,
    </p>
    
    <p style="color: #666; font-size: 15px; line-height: 1.6; margin-bottom: 25px;">
      Nous vous confirmons la bonne réception de votre paiement pour la facture 
      concernant l'accueil de <strong>${data.childName}</strong>. Merci !
    </p>
    
    ${infoBox('✅ Facture acquittée', `
      <strong>Numéro :</strong> ${data.invoiceNumber}<br>
      <strong>Période :</strong> du ${data.periodStart} au ${data.periodEnd}<br>
      <strong>Date de paiement :</strong> ${data.paidDate}
    `, '#22c55e')}
    
    <div style="background: linear-gradient(135deg, #22c55e 0%, #4ade80 100%); padding: 25px; border-radius: 12px; margin: 25px 0; text-align: center;">
      <p style="margin: 0 0 8px 0; font-weight: 500; color: rgba(255,255,255,0.9); font-size: 14px;">Montant réglé</p>
      <p style="margin: 0; font-size: 32px; font-weight: 700; color: #ffffff;">${formatCurrencyEmail(data.totalAmount)}</p>
    </div>
    
    <p style="color: #666; font-size: 14px; line-height: 1.6; margin-bottom: 25px;">
      📎 <strong>La facture acquittée est jointe à cet email.</strong>
    </p>
    
    ${ctaButton('Voir mon historique')}
    
    <p style="color: #888; font-size: 13px; line-height: 1.6; margin-top: 30px; text-align: center;">
      Merci de votre confiance !<br>
      L'équipe ${data.structureName}
    </p>
  `;
  
  return await wrapEmailTemplate(content);
}

