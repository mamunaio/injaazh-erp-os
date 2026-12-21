'use server';

import dbConnect from '@/lib/mongodb';
import { Invoice } from '@/models/Invoice';
import { getAuthUser, requireWriteAuth } from '@/lib/auth';
import { z } from 'zod';
import { dateInput, numberInput, objectId, parseInput } from '@/lib/validation';

const text = (max = 500) => z.string().max(max);
const invoiceItemSchema = z.object({
  // Kept so editing an invoice does not give every line item a new id.
  _id: objectId.optional(),
  description: text(2000),
  quantity: numberInput.optional(),
  rate: numberInput.optional(),
  total: numberInput.optional(),
});
// Fields the invoice builder sends. Status values and defaults come from the Mongoose model.
const invoiceFields = {
  invoiceNumber: text(100).optional(),
  companyName: text().optional(),
  companyTagline: text().optional(),
  companyEmail: text().optional(),
  companyWebsite: text().optional(),
  companyAddress: text(1000).optional(),
  clientName: text().trim().min(1, 'Client name is required'),
  clientEmail: text().optional(),
  clientAddress: text(1000).optional(),
  issueDate: dateInput.optional(),
  dueDate: dateInput,
  items: z.array(invoiceItemSchema).max(500).optional(),
  subtotal: numberInput.optional(),
  taxRate: numberInput.optional(),
  taxAmount: numberInput.optional(),
  discountAmount: numberInput.optional(),
  total: numberInput.optional(),
  status: text(50).optional(),
  notes: text(5000).optional(),
};
const createInvoiceSchema = z.object(invoiceFields);
const updateInvoiceSchema = z.object(invoiceFields).partial();

export async function getInvoices() {
  try {
    const authUser = await getAuthUser();
    if (!authUser) {
      return { success: false, error: 'Unauthorized: Authentication required.', data: [] };
    }

    await dbConnect();
    const invoices = await Invoice.find({}).sort({ createdAt: -1 }).lean();

    // Serialize object IDs
    return {
      success: true,
      data: JSON.parse(JSON.stringify(invoices))
    };
  } catch (error: any) {
    console.error('Error fetching invoices:', error);
    return { success: false, error: error.message || 'Failed to fetch invoices' };
  }
}

export async function getInvoice(id: string) {
  try {
    const authUser = await getAuthUser();
    if (!authUser) {
      return { success: false, error: 'Unauthorized: Authentication required.' };
    }

    await dbConnect();
    const invoice = await Invoice.findById(id).lean();
    if (!invoice) return { success: false, error: 'Invoice not found' };

    return {
      success: true,
      data: JSON.parse(JSON.stringify(invoice))
    };
  } catch (error: any) {
    console.error('Error fetching invoice:', error);
    return { success: false, error: error.message || 'Failed to fetch invoice' };
  }
}

export async function createInvoice(data: any) {
  try {
    await requireWriteAuth();
    data = parseInput(createInvoiceSchema, data);
    await dbConnect();

    // Auto generate invoice number if not provided
    if (!data.invoiceNumber) {
      const count = await Invoice.countDocuments();
      const year = new Date().getFullYear();
      data.invoiceNumber = `INV-${year}-${String(count + 1).padStart(3, '0')}`;
    }

    const newInvoice = await Invoice.create(data);

    return {
      success: true,
      data: JSON.parse(JSON.stringify(newInvoice)),
      message: 'Invoice created successfully'
    };
  } catch (error: any) {
    console.error('Error creating invoice:', error);
    return { success: false, error: error.message || 'Failed to create invoice' };
  }
}

export async function updateInvoice(id: string, data: any) {
  try {
    await requireWriteAuth();
    id = parseInput(objectId, id);
    data = parseInput(updateInvoiceSchema, data);
    await dbConnect();
    const updated = await Invoice.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();

    if (!updated) return { success: false, error: 'Invoice not found' };

    return {
      success: true,
      data: JSON.parse(JSON.stringify(updated)),
      message: 'Invoice updated successfully'
    };
  } catch (error: any) {
    console.error('Error updating invoice:', error);
    return { success: false, error: error.message || 'Failed to update invoice' };
  }
}

export async function deleteInvoice(id: string) {
  try {
    await requireWriteAuth();
    await dbConnect();
    const deleted = await Invoice.findByIdAndDelete(id);

    if (!deleted) return { success: false, error: 'Invoice not found' };

    return {
      success: true,
      message: 'Invoice deleted successfully'
    };
  } catch (error: any) {
    console.error('Error deleting invoice:', error);
    return { success: false, error: error.message || 'Failed to delete invoice' };
  }
}
