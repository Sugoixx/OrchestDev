/**
 * @fileoverview Générateur PDF pour les factures
 * Utilise pdfkit pour créer des factures au format PDF
 */

import PDFDocument from 'pdfkit';
import { Invoice, InvoiceItem, InvoiceStatus, InvoiceType } from '../../modules/invoicing/invoicing.schema';
import { formatEuro } from './pricingCalculator';

interface StructureInfo {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  siret?: string;
}

interface InvoicePdfOptions {
  invoice: Invoice;
  structure: StructureInfo;
  parentEmail?: string;
}

/**
 * Génère un PDF de facture et retourne le buffer
 */
export async function generateInvoicePdf(options: InvoicePdfOptions): Promise<Buffer> {
  const { invoice, structure } = options;

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 50,
        info: {
          Title: `Facture ${invoice.invoice_number || `#${invoice.id}`}`,
          Author: structure.name,
          Subject: 'Facture crèche',
          Creator: 'Les Petits Marmailles'
        }
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // ─── Header ────────────────────────────────────────────────────────
      // Logo / Titre structure
      doc.font('Helvetica-Bold')
         .fontSize(24)
         .fillColor('#E86A33')
         .text(structure.name, 50, 50);

      // Infos structure
      doc.font('Helvetica')
         .fontSize(10)
         .fillColor('#666666');
      
      let yPos = 80;
      if (structure.address) {
        doc.text(structure.address, 50, yPos);
        yPos += 14;
      }
      if (structure.phone) {
        doc.text(`Tél: ${structure.phone}`, 50, yPos);
        yPos += 14;
      }
      if (structure.email) {
        doc.text(`Email: ${structure.email}`, 50, yPos);
        yPos += 14;
      }
      if (structure.siret) {
        doc.text(`SIRET: ${structure.siret}`, 50, yPos);
        yPos += 14;
      }

      // ─── Numéro de facture ──────────────────────────────────────────────
      const invoiceNumber = invoice.invoice_number || `FAC-${invoice.id}`;
      doc.font('Helvetica-Bold')
         .fontSize(18)
         .fillColor('#333333')
         .text(`Facture ${invoiceNumber}`, 350, 50, { align: 'right' });

      // Status badge
      const statusText = getStatusText(invoice.status);
      const statusColor = getStatusColor(invoice.status);
      doc.font('Helvetica')
         .fontSize(12)
         .fillColor(statusColor)
         .text(statusText, 350, 75, { align: 'right' });

      // Date
      const invoiceDate = invoice.invoice_date 
        ? new Date(invoice.invoice_date).toLocaleDateString('fr-FR')
        : new Date().toLocaleDateString('fr-FR');
      doc.font('Helvetica')
         .fontSize(10)
         .fillColor('#666666')
         .text(`Date: ${invoiceDate}`, 350, 95, { align: 'right' });

      // ─── Infos client ───────────────────────────────────────────────────
      yPos = 150;
      doc.font('Helvetica-Bold')
         .fontSize(12)
         .fillColor('#333333')
         .text('Facturer à:', 50, yPos);
      
      yPos += 18;
      doc.font('Helvetica')
         .fontSize(11)
         .fillColor('#333333');
      
      if (invoice.parent_name) {
        doc.text(invoice.parent_name, 50, yPos);
        yPos += 15;
      }
      
      if (invoice.child_first_name && invoice.child_last_name) {
        doc.text(`Enfant: ${invoice.child_first_name} ${invoice.child_last_name}`, 50, yPos);
        yPos += 15;
      }

      // ─── Période de facturation ─────────────────────────────────────────
      const periodStart = new Date(invoice.period_start).toLocaleDateString('fr-FR');
      const periodEnd = new Date(invoice.period_end).toLocaleDateString('fr-FR');
      
      doc.font('Helvetica')
         .fontSize(10)
         .fillColor('#666666')
         .text(`Période: du ${periodStart} au ${periodEnd}`, 350, 150, { align: 'right' });

      // Type de facture
      const invoiceTypeText = getInvoiceTypeText(invoice.invoice_type);
      doc.text(`Type: ${invoiceTypeText}`, 350, 165, { align: 'right' });

      // ─── Informations contrat ───────────────────────────────────────────
      const contractId = (invoice as any).contract_id;
      const contractDate = (invoice as any).contract_date;
      const hasSignedContract = (invoice as any).has_signed_contract;
      const billingMode = (invoice as any).billing_mode;

      let contractInfoY = 185;
      if (hasSignedContract && contractId) {
        const contractDateStr = contractDate 
          ? new Date(contractDate).toLocaleDateString('fr-FR')
          : null;

        if (billingMode === 'occasionnel') {
          // Mode occasionnel MAIS contrat signé existant
          doc.font('Helvetica')
             .fontSize(9)
             .fillColor('#F59E0B')
             .text(`Contrat n° ${contractId} en cours — Début le ${contractDateStr || 'N/A'}`, 350, contractInfoY, { align: 'right' });
        } else {
          // Mode forfait avec contrat
          doc.font('Helvetica')
             .fontSize(9)
             .fillColor('#22C55E')
             .text(`Contrat n° ${contractId}`, 350, contractInfoY, { align: 'right' });
          if (contractDateStr) {
            contractInfoY += 12;
            doc.text(`Contrat signé le ${contractDateStr}`, 350, contractInfoY, { align: 'right' });
          }
        }
      } else {
        // Pas de contrat signé
        doc.font('Helvetica')
           .fontSize(9)
           .fillColor('#EF4444')
           .text('Facturé en occasionnel — Aucun contrat signé', 350, contractInfoY, { align: 'right' });
      }

      // ─── Tableau des lignes ─────────────────────────────────────────────
      yPos = 220;
      
      // Header du tableau
      doc.rect(50, yPos, 500, 25)
         .fill('#E86A33');
      
      doc.font('Helvetica-Bold')
         .fontSize(10)
         .fillColor('#FFFFFF');
      
      doc.text('Description', 55, yPos + 7);
      doc.text('Qté', 320, yPos + 7, { width: 40, align: 'right' });
      doc.text('Prix unit.', 365, yPos + 7, { width: 60, align: 'right' });
      doc.text('Total', 430, yPos + 7, { width: 70, align: 'right' });
      
      yPos += 25;

      // Lignes du tableau
      doc.font('Helvetica')
         .fontSize(10)
         .fillColor('#333333');

      const items = invoice.items || generateDefaultItems(invoice);
      let alternateRow = false;

      for (const item of items) {
        if (alternateRow) {
          doc.rect(50, yPos, 500, 22).fill('#F8F8F8');
        }
        
        doc.fillColor('#333333')
           .text(item.description, 55, yPos + 6, { width: 260 });
        doc.text(item.quantity.toString(), 320, yPos + 6, { width: 40, align: 'right' });
        doc.text(formatCurrency(item.unit_price), 365, yPos + 6, { width: 60, align: 'right' });
        doc.text(formatCurrency(item.amount), 430, yPos + 6, { width: 70, align: 'right' });
        
        yPos += 22;
        alternateRow = !alternateRow;
      }

      // ─── Totaux ─────────────────────────────────────────────────────────
      yPos += 20;
      
      // Ligne de séparation
      doc.moveTo(350, yPos)
         .lineTo(550, yPos)
         .strokeColor('#CCCCCC')
         .stroke();
      
      yPos += 10;

      // Sous-total
      doc.font('Helvetica')
         .fontSize(10)
         .fillColor('#666666')
         .text('Sous-total HT:', 350, yPos)
         .text(formatCurrency(invoice.total_ht), 430, yPos, { width: 70, align: 'right' });
      
      yPos += 18;

      // Déductions absences
      if (invoice.absences_deduction > 0) {
        doc.fillColor('#22C55E')
           .text('Déduction absences:', 350, yPos)
           .text(`-${formatCurrency(invoice.absences_deduction)}`, 430, yPos, { width: 70, align: 'right' });
        yPos += 18;
      }

      // Heures supplémentaires
      if (invoice.extra_hours_amount > 0) {
        doc.fillColor('#F59E0B')
           .text('Heures supplémentaires:', 350, yPos)
           .text(`+${formatCurrency(invoice.extra_hours_amount)}`, 430, yPos, { width: 70, align: 'right' });
        yPos += 18;
      }

      // PAJE
      if (invoice.paje_amount > 0) {
        doc.fillColor('#22C55E')
           .text('Aide PAJE:', 350, yPos)
           .text(`-${formatCurrency(invoice.paje_amount)}`, 430, yPos, { width: 70, align: 'right' });
        yPos += 18;
      }

      // Frais de dossier (première facture)
      if (invoice.is_first_invoice && invoice.registration_fee > 0) {
        doc.fillColor('#666666')
           .text('Frais de dossier:', 350, yPos)
           .text(formatCurrency(invoice.registration_fee), 430, yPos, { width: 70, align: 'right' });
        yPos += 18;
      }

      // Total à payer
      yPos += 5;
      doc.rect(345, yPos, 205, 30)
         .fill('#E86A33');
      
      doc.font('Helvetica-Bold')
         .fontSize(14)
         .fillColor('#FFFFFF')
         .text('TOTAL À PAYER:', 350, yPos + 8)
         .text(formatCurrency(invoice.total_to_pay), 430, yPos + 8, { width: 70, align: 'right' });

      // ─── Pied de page ───────────────────────────────────────────────────
      const footerY = 750;
      
      // Crédit d'impôt
      if (invoice.tax_credit_amount > 0) {
        doc.font('Helvetica')
           .fontSize(9)
           .fillColor('#666666')
           .text(`💡 Montant estimé de crédit d'impôt: ${formatCurrency(invoice.tax_credit_amount)}`, 50, footerY);
      }

      // Caution (si première facture)
      if (invoice.is_first_invoice && invoice.deposit_amount > 0) {
        doc.text(`⚠️ Caution de ${formatCurrency(invoice.deposit_amount)} demandée (non encaissée, restituée en fin de contrat)`, 50, footerY + 15);
      }

      // Notes
      if (invoice.notes) {
        doc.fontSize(9)
           .fillColor('#666666')
           .text(`Notes: ${invoice.notes}`, 50, footerY + 35, { width: 500 });
      }

      // Mention légale
      doc.fontSize(8)
         .fillColor('#999999')
         .text('TVA non applicable - Article 261 du CGI', 50, footerY + 60);
      
      doc.text('Merci de régler cette facture dans les 15 jours suivant réception.', 50, footerY + 75);

      // Finaliser le PDF
      doc.end();

    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Génère les items par défaut à partir des données de la facture
 */
function generateDefaultItems(invoice: Invoice): InvoiceItem[] {
  const items: InvoiceItem[] = [];

  // Base
  if (invoice.base_amount > 0) {
    items.push({
      id: 1,
      description: `Accueil ${invoice.billing_mode === 'forfait' ? 'forfaitaire' : 'occasionnel'} - ${invoice.scheduled_half_days} demi-journées`,
      category: 'base',
      quantity: 1,
      unit_price: invoice.base_amount,
      amount: invoice.base_amount
    });
  }

  // Absences non justifiées (déduction)
  if (invoice.absences_deduction > 0 && invoice.unjustified_absences > 0) {
    items.push({
      id: 2,
      description: `Déduction absences non justifiées (${invoice.unjustified_absences} demi-journées)`,
      category: 'absence',
      quantity: invoice.unjustified_absences,
      unit_price: -invoice.absences_deduction / invoice.unjustified_absences,
      amount: -invoice.absences_deduction
    });
  }

  // Heures supplémentaires
  if (invoice.extra_hours > 0 && invoice.extra_hours_amount > 0) {
    items.push({
      id: 3,
      description: `Heures supplémentaires (${invoice.extra_hours}h)`,
      category: 'extra',
      quantity: invoice.extra_hours,
      unit_price: invoice.extra_hours_rate,
      amount: invoice.extra_hours_amount
    });
  }

  // Frais de dossier
  if (invoice.is_first_invoice && invoice.registration_fee > 0) {
    items.push({
      id: 4,
      description: 'Frais de dossier (première inscription)',
      category: 'fee',
      quantity: 1,
      unit_price: invoice.registration_fee,
      amount: invoice.registration_fee
    });
  }

  // PAJE (remise)
  if (invoice.paje_amount > 0) {
    items.push({
      id: 5,
      description: 'Aide CAF / PAJE',
      category: 'discount',
      quantity: 1,
      unit_price: -invoice.paje_amount,
      amount: -invoice.paje_amount
    });
  }

  return items;
}

function getStatusText(status: InvoiceStatus): string {
  const statusMap: Record<InvoiceStatus, string> = {
    [InvoiceStatus.DRAFT]: 'Brouillon',
    [InvoiceStatus.PENDING]: 'En attente',
    [InvoiceStatus.SENT]: 'Envoyée',
    [InvoiceStatus.PAID]: 'Payée',
    [InvoiceStatus.OVERDUE]: 'En retard',
    [InvoiceStatus.CANCELLED]: 'Annulée'
  };
  return statusMap[status] || status;
}

function getStatusColor(status: InvoiceStatus): string {
  const colorMap: Record<InvoiceStatus, string> = {
    [InvoiceStatus.DRAFT]: '#6B7280',
    [InvoiceStatus.PENDING]: '#F59E0B',
    [InvoiceStatus.SENT]: '#3B82F6',
    [InvoiceStatus.PAID]: '#22C55E',
    [InvoiceStatus.OVERDUE]: '#EF4444',
    [InvoiceStatus.CANCELLED]: '#9CA3AF'
  };
  return colorMap[status] || '#666666';
}

function getInvoiceTypeText(type: InvoiceType): string {
  const typeMap: Record<InvoiceType, string> = {
    [InvoiceType.MONTHLY]: 'Mensuelle',
    [InvoiceType.PERIOD]: 'Période',
    [InvoiceType.FIRST]: 'Première facture',
    [InvoiceType.CLOSING]: 'Clôture',
    [InvoiceType.ADJUSTMENT]: 'Régularisation'
  };
  return typeMap[type] || type;
}

// Alias local — source : pricingCalculator.formatEuro
const formatCurrency = (amount: number) => formatEuro(amount);
