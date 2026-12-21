'use server';

import dbConnect from '@/lib/mongodb';
import MarketplaceClient from '@/models/MarketplaceClient';
import { revalidatePath } from 'next/cache';
import { getAuthUser, requireWriteAuth } from '@/lib/auth';
import { z } from 'zod';
import { numberInput, objectId, parseInput } from '@/lib/validation';

const str = (max = 500) => z.string().max(max);
// Platform values are checked by the Mongoose model.
const marketplaceClientFields = {
  name: str().trim().min(1, 'Client name is required'),
  company: str().optional(),
  email: str().optional(),
  timezone: str(100).optional(),
  country: str(100).optional(),
  profileLink: str(2000).optional(),
  // May hold an uploaded picture as a data URL.
  profilePic: str(8_000_000).optional(),
  platform: str(50).optional(),
  totalSpent: numberInput.optional(),
  notes: str(20000).optional(),
};
const createMarketplaceClientSchema = z.object(marketplaceClientFields);
const updateMarketplaceClientSchema = z.object(marketplaceClientFields).partial();

export async function getMarketplaceClients() {
  try {
    const authUser = await getAuthUser();
    if (!authUser) {
      return { success: false, error: 'Unauthorized: Authentication required.', data: [] };
    }

    await dbConnect();
    const clients = await MarketplaceClient.find().sort({ createdAt: -1 });

    let parsed = JSON.parse(JSON.stringify(clients));
    if (authUser.role === 'admin') {
      parsed = parsed.map((c: any) => {
        if (c.platform === 'Direct') {
          return {
            ...c,
            name: 'Confidential Client',
            company: c.company ? 'Confidential Company' : c.company,
            email: c.email ? 'hidden@example.com' : c.email,
            profileLink: '',
            notes: 'Confidential'
          };
        }
        return c;
      });
    }

    return { success: true, data: parsed };
  } catch (error: any) {
    console.error('Error fetching marketplace clients:', error);
    return { success: false, error: error.message || 'Failed to fetch clients' };
  }
}

export async function getMarketplaceClientById(id: string) {
  try {
    const authUser = await getAuthUser();
    if (!authUser) {
      return { success: false, error: 'Unauthorized: Authentication required.', data: null };
    }

    await dbConnect();
    const client = await MarketplaceClient.findById(id);
    if (!client) {
      return { success: false, error: 'Client not found' };
    }

    let parsed = JSON.parse(JSON.stringify(client));

    if (authUser.role === 'admin' && parsed.platform === 'Direct') {
      parsed.name = 'Confidential Client';
      parsed.company = parsed.company ? 'Confidential Company' : parsed.company;
      parsed.email = parsed.email ? 'hidden@example.com' : parsed.email;
      parsed.profileLink = '';
      parsed.notes = 'Confidential';
    }

    return { success: true, data: parsed };
  } catch (error: any) {
    console.error('Error fetching client by id:', error);
    return { success: false, error: error.message || 'Failed to fetch client' };
  }
}

export async function createMarketplaceClient(data: any) {
  try {
    await requireWriteAuth();
    data = parseInput(createMarketplaceClientSchema, data);
    await dbConnect();
    const newClient = await MarketplaceClient.create(data);

    // Revalidate paths that might display this data
    revalidatePath('/marketplace');
    revalidatePath('/marketplace/clients');
    revalidatePath('/marketplace/[platform]', 'page');

    return { success: true, data: JSON.parse(JSON.stringify(newClient)) };
  } catch (error: any) {
    console.error('Error creating client:', error);
    return { success: false, error: error.message || 'Failed to create client' };
  }
}

export async function updateMarketplaceClient(id: string, data: any) {
  try {
    await requireWriteAuth();
    id = parseInput(objectId, id);
    data = parseInput(updateMarketplaceClientSchema, data);
    await dbConnect();
    const updatedClient = await MarketplaceClient.findByIdAndUpdate(id, data, { new: true, runValidators: true });

    if (!updatedClient) {
      return { success: false, error: 'Client not found' };
    }

    revalidatePath('/marketplace');
    revalidatePath('/marketplace/clients');
    revalidatePath('/marketplace/[platform]', 'page');

    return { success: true, data: JSON.parse(JSON.stringify(updatedClient)) };
  } catch (error: any) {
    console.error('Error updating client:', error);
    return { success: false, error: error.message || 'Failed to update client' };
  }
}

export async function deleteMarketplaceClient(id: string) {
  try {
    await requireWriteAuth();
    await dbConnect();
    const deletedClient = await MarketplaceClient.findByIdAndDelete(id);

    if (!deletedClient) {
      return { success: false, error: 'Client not found' };
    }

    revalidatePath('/marketplace');
    revalidatePath('/marketplace/clients');
    revalidatePath('/marketplace/[platform]', 'page');

    return { success: true, message: 'Client deleted successfully' };
  } catch (error: any) {
    console.error('Error deleting client:', error);
    return { success: false, error: error.message || 'Failed to delete client' };
  }
}
