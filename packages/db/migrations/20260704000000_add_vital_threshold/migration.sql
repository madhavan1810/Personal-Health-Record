-- CreateTable
CREATE TABLE "vital_thresholds" (
    "id" UUID NOT NULL,
    "clinicId" UUID NOT NULL,
    "vitalName" TEXT NOT NULL,
    "minVal" DOUBLE PRECISION,
    "maxVal" DOUBLE PRECISION,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "vital_thresholds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vital_thresholds_clinicId_idx" ON "vital_thresholds"("clinicId");

-- CreateIndex
CREATE UNIQUE INDEX "vital_thresholds_clinicId_vitalName_key" ON "vital_thresholds"("clinicId", "vitalName");

-- AddForeignKey
ALTER TABLE "vital_thresholds" ADD CONSTRAINT "vital_thresholds_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
