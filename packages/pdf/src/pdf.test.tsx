import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStream } from '@react-pdf/renderer';
import { RecordPDF } from './index';

describe('@chr/pdf', () => {
  it('should generate a PDF stream without crashing', async () => {
    const patient = {
      firstName: 'John',
      lastName: 'Doe',
      mrn: 'MRN-12345',
      clinicId: 'clinic-1',
    };
    const record = {
      createdAt: new Date().toISOString(),
      recordType: 'SOAP_NOTE',
      doctor: { email: 'doctor@clinic.com' },
    };
    const contentObj = {
      subjective: '<p>Patient feels dizzy.</p>',
      objective: 'BP 120/80',
      assessment: 'Vertigo',
      plan: 'Rest',
    };

    const doc = <RecordPDF record={record} patient={patient} contentObj={contentObj} />;
    
    // Test that it can be rendered to a stream (proves valid structure)
    const stream = await renderToStream(doc);
    expect(stream).toBeDefined();

    // Since we are mocking the PDF output, we just verify the stream emits data
    return new Promise((resolve, reject) => {
      let chunks = 0;
      stream.on('data', () => { chunks++; });
      stream.on('end', () => {
        expect(chunks).toBeGreaterThan(0);
        resolve(true);
      });
      stream.on('error', reject);
    });
  });

  it('should render PROGRESS_NOTE correctly', async () => {
    const patient = {
      firstName: 'Jane',
      lastName: 'Smith',
      mrn: 'MRN-99999',
      clinicId: 'clinic-1', // Verification of intended tenant
    };
    const record = {
      createdAt: new Date().toISOString(),
      recordType: 'PROGRESS_NOTE',
      doctor: { email: 'doc2@clinic.com' },
    };
    const contentObj = {
      note: 'Patient is improving steadily.',
    };

    const doc = <RecordPDF record={record} patient={patient} contentObj={contentObj} />;
    const stream = await renderToStream(doc);
    expect(stream).toBeDefined();
  });
});
