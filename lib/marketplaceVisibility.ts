/** Direct projects are between the owner and the client. An admin sees that they exist, not whose they are. */
export function hideDirectProject<T extends { platform?: string; clientDetails?: any }>(project: T, role: string | undefined): T {
  if (role !== 'admin' || project.platform !== 'Direct') return project;
  return {
    ...project,
    title: 'Confidential Direct Project',
    clientDetails: project.clientDetails ? { ...project.clientDetails, clientName: 'Confidential Client' } : project.clientDetails,
    notes: 'Confidential',
    url: '',
  };
}
