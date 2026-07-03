'use client';

import { useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import { trpc } from '@/lib/trpc/client';
import { useRouter } from 'next/navigation';
import { FileText, Save, Loader2, ChevronDown, ChevronUp } from 'lucide-react';

interface EditorSectionProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

function EditorSection({ label, placeholder, value, onChange }: EditorSectionProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder }),
      CharacterCount,
    ],
    content: value,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: 'prose prose-sm max-w-none focus:outline-none min-h-[120px] p-4',
      },
    },
  });

  return (
    <div className="border border-border rounded-xl overflow-hidden mb-4 bg-surface shadow-sm">
      <div 
        className="px-4 py-3 bg-surface-hover/50 border-b border-border flex justify-between items-center cursor-pointer select-none hover:bg-surface-hover transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <span className="font-bold text-foreground text-sm uppercase tracking-wider">{label}</span>
        <button type="button" className="text-muted hover:text-foreground">
          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>
      {isExpanded && editor && (
        <div className="bg-white">
          <EditorContent editor={editor} />
          <div className="text-right text-xs text-muted/60 px-4 py-2 border-t border-border/50 bg-surface">
            {editor.storage.characterCount.characters()} characters
          </div>
        </div>
      )}
    </div>
  );
}

interface ClinicalRecordFormProps {
  patientId: string;
  recordType: 'SOAP_NOTE' | 'CONSULTATION' | 'PROGRESS_NOTE' | 'DISCHARGE_SUMMARY' | 'REFERRAL' | 'PROCEDURE_NOTE';
  appointmentId?: string;
  onSuccess?: () => void;
}

export function ClinicalRecordForm({ patientId, recordType, appointmentId, onSuccess }: ClinicalRecordFormProps) {
  const router = useRouter();
  
  // Form State
  const [subjective, setSubjective] = useState('');
  const [objective, setObjective] = useState('');
  const [assessment, setAssessment] = useState('');
  const [plan, setPlan] = useState('');
  const [nursingNotes, setNursingNotes] = useState('');
  
  const [errorMsg, setErrorMsg] = useState('');

  const createRecord = trpc.records.create.useMutation({
    onSuccess: () => {
      setSubjective('');
      setObjective('');
      setAssessment('');
      setPlan('');
      setNursingNotes('');
      router.refresh();
      if (onSuccess) onSuccess();
    },
    onError: (err) => {
      setErrorMsg(err.message);
    }
  });

  const isNurseNote = recordType === 'PROGRESS_NOTE';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    
    let payload;
    if (isNurseNote) {
      if (!nursingNotes || nursingNotes === '<p></p>') {
        setErrorMsg('Please enter your nursing notes.');
        return;
      }
      payload = { nursingNotes };
    } else {
      if ((!subjective || subjective === '<p></p>') && (!objective || objective === '<p></p>') && (!assessment || assessment === '<p></p>') && (!plan || plan === '<p></p>')) {
        setErrorMsg('Please fill out at least one section of the SOAP note.');
        return;
      }
      payload = { subjective, objective, assessment, plan };
    }

    const jsonContent = JSON.stringify(payload);

    createRecord.mutate({
      patientId,
      recordType,
      content: jsonContent,
      diagnosisCodes: [], // For simplicity, leaving empty as the prompt implies we're just structuring the content.
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg && (
        <div className="p-3 bg-red/10 text-red border border-red/20 rounded-xl text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {isNurseNote ? (
        <EditorSection 
          label="Nursing Notes" 
          placeholder="Enter detailed nursing observations, interventions, and patient responses..." 
          value={nursingNotes} 
          onChange={setNursingNotes} 
        />
      ) : (
        <>
          <EditorSection 
            label="Subjective" 
            placeholder="Patient's complaints, history of present illness, symptoms..." 
            value={subjective} 
            onChange={setSubjective} 
          />
          <EditorSection 
            label="Objective" 
            placeholder="Vital signs, physical exam findings, lab results..." 
            value={objective} 
            onChange={setObjective} 
          />
          <EditorSection 
            label="Assessment" 
            placeholder="Diagnosis, medical interpretation, differential diagnosis..." 
            value={assessment} 
            onChange={setAssessment} 
          />
          <EditorSection 
            label="Plan" 
            placeholder="Treatment plan, medications, follow-up instructions..." 
            value={plan} 
            onChange={setPlan} 
          />
        </>
      )}

      <div className="flex justify-end pt-4">
        <button
          type="submit"
          disabled={createRecord.isPending}
          className="btn-primary flex items-center gap-2"
        >
          {createRecord.isPending ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Save className="w-5 h-5" />
          )}
          Save {isNurseNote ? 'Nursing Note' : 'SOAP Note'}
        </button>
      </div>
    </form>
  );
}
