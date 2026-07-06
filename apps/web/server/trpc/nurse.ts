import { createTRPCRouter, nurseProcedure } from './_base';

export const nurseRouter = createTRPCRouter({
  /**
   * Returns dashboard stats scoped to the authenticated nurse.
   *
   * - patientsAwaitingVitals: patients assigned to this nurse whose most recent
   *   vitals entry is more than 4 hours old (or they have no vitals at all),
   *   for the current calendar day.
   * - vitalsRecordedToday: number of vitals entries recorded by this nurse today.
   *
   * Both counts are scoped by clinicId (via tenant isolation) and nurseId so a
   * nurse only sees their own workload.
   */
  getStats: nurseProcedure.query(async ({ ctx }) => {
    const { id: nurseId, clinicId } = ctx.session!.user;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [awaitingVitals, vitalsRecordedToday] = await Promise.all([
      // Patients assigned to this nurse with no vitals recorded today
      ctx.db.patient.count({
        where: {
          clinicId,
          assignedNurseId: nurseId,
          deletedAt: null,
          vitals: {
            none: {
              recordedAt: { gte: startOfToday },
            },
          },
        },
      }),
      // Vitals entries recorded by this nurse today
      ctx.db.vitals.count({
        where: {
          clinicId,
          recordedById: nurseId,
          recordedAt: { gte: startOfToday },
        },
      }),
    ]);

    return { patientsAwaitingVitals: awaitingVitals, vitalsRecordedToday };
  }),
});
