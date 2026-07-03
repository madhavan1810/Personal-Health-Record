'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { trpc } from '@/lib/trpc/client';
import { useSession } from 'next-auth/react';
import { Upload } from 'lucide-react';

export function UploadAttachmentForm({ patientId, onUploaded }: { patientId: string; onUploaded?: () => void }) {
  const { data: session } = useSession();
  const router = useRouter();
  
  const [fileType, setFileType] = useState('OTHER');
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');

  const getUploadUrl = trpc.attachments.getUploadUrl.useMutation();

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    // Hardcoded allowed mime types from the router
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      setError('Invalid file type. Allowed: JPEG, PNG, WEBP, PDF.');
      return;
    }
    
    // 10MB limit
    if (file.size > 10 * 1024 * 1024) {
      setError('File is too large. Max size is 10MB.');
      return;
    }

    try {
      setIsUploading(true);
      setError('');

      // 1. Get signed URL from TRPC
      const { uploadUrl } = await getUploadUrl.mutateAsync({
        patientId,
        filename: file.name,
        mimeType: file.type as any,
        fileSize: file.size,
        description: fileType, // Map fileType select to description
      });

      // 2. Upload directly to Supabase Storage via signed URL
      const res = await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type,
        },
      });

      if (!res.ok) {
        throw new Error('Failed to upload file to storage');
      }

      setFile(null);
      setFileType('OTHER');
      if (onUploaded) onUploaded();
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  // Client-side role gate (only STAFF can upload)
  const role = session?.user?.role;
  if (!role || !['DOCTOR', 'NURSE', 'ADMIN', 'LAB_TECH'].includes(role)) {
    return null; // Hidden for PATIENT and RECEPTIONIST
  }

  return (
    <div className="rounded-3xl p-6 mb-8" style={{ background: '#F2F4FA', boxShadow: '6px 6px 12px #C8CAD4, -6px -6px 12px #FFFFFF' }}>
      <h2 className="text-xl font-bold text-[#1E2035] mb-6 flex items-center gap-2">
        <Upload className="w-5 h-5 text-blue" />
        Upload Attachment
      </h2>
      <form onSubmit={handleUpload} className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#9898B8] uppercase">Record Type</label>
          <select 
            value={fileType}
            onChange={(e) => setFileType(e.target.value)}
            className="w-full px-4 py-3 text-sm text-[#1E2035] rounded-xl outline-none"
            style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
            required
          >
            <option value="LAB_SCAN">Lab Scan</option>
            <option value="XRAY">X-Ray</option>
            <option value="MRI">MRI</option>
            <option value="READING">Reading</option>
            <option value="OTHER">Other</option>
          </select>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold text-[#9898B8] uppercase">File</label>
          <input 
            type="file"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="w-full px-4 py-3 text-sm text-[#5A5A7A] rounded-xl outline-none file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue/10 file:text-blue hover:file:bg-blue/20"
            style={{ background: '#EEF0F5', boxShadow: 'inset 4px 4px 8px #C8CAD4, inset -4px -4px 8px #FFFFFF' }}
            required
            accept="image/jpeg,image/png,image/webp,application/pdf"
          />
        </div>

        {error && <div className="md:col-span-2 text-sm text-red-500">{error}</div>}

        <div className="md:col-span-2 pt-4 flex justify-end">
          <button 
            type="submit"
            disabled={isUploading || !file}
            className="px-8 py-3 text-white font-semibold text-sm rounded-xl transition-all hover:-translate-y-0.5 active:scale-95 disabled:opacity-50"
            style={{ background: '#FF6B35', boxShadow: '4px 4px 8px #C8CAD4, -4px -4px 8px #FFFFFF' }}
          >
            {isUploading ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </form>
    </div>
  );
}
