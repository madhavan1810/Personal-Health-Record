import { createTRPCRouter } from './_base';
import { authRouter } from './auth';
import { userRouter } from './user';
import { patientRouter } from './patient';
import { vitalsRouter } from './vitals';
import { recordsRouter } from './records';
import { aiRouter } from './ai';
import { appointmentRouter } from './appointment';
import { prescriptionRouter } from './prescription';
import { labRouter } from './lab';
import { notificationRouter } from './notification';
import { adminRouter } from './admin';
import { searchRouter } from './search';
import { attachmentRouter } from './attachment';
import { nurseRouter } from './nurse';

export const appRouter = createTRPCRouter({
  auth: authRouter,
  user: userRouter,
  patients: patientRouter,
  vitals: vitalsRouter,
  records: recordsRouter,
  ai: aiRouter,
  appointments: appointmentRouter,
  prescriptions: prescriptionRouter,
  labs: labRouter,
  notifications: notificationRouter,
  admin: adminRouter,
  search: searchRouter,
  attachments: attachmentRouter,
  nurse: nurseRouter,
});

export type AppRouter = typeof appRouter;
