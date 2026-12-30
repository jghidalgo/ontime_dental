'use client';

import { useState, type FormEvent, useEffect } from 'react';
import { useMutation, useQuery, gql } from '@apollo/client';
import { CREATE_LAB_CASE } from '@/graphql/lab-mutations';
import { useTranslations } from '@/lib/i18n';
import { getUserSession } from '@/lib/permissions';

const GET_LABORATORIES = gql`
  query GetLaboratories {
    laboratories {
      id
      name
      procedures {
        name
        dailyCapacity
      }
    }
  }
`;

const GET_ALL_CLINICS = gql`
  query GetAllClinics {
    clinicLocations {
      id
      companyId
      companyName
      clinics {
        clinicId
        name
        address
        city
      }
    }
  }
`;

const GET_USERS_BY_COMPANY = gql`
  query GetUsersByCompany($companyId: ID!) {
    users(companyId: $companyId) {
      id
      name
      email
      role
    }
  }
`;

const GET_ALL_LAB_TECHNICIANS = gql`
  query GetAllLabTechnicians {
    users {
      id
      name
      email
      role
    }
  }
`;

const GET_PATIENTS = gql`
  query GetPatients($companyId: ID, $search: String) {
    patients(companyId: $companyId, search: $search) {
      id
      firstName
      lastName
      birthday
      email
      phone
    }
  }
`;

type CreateCaseModalProps = {
  procedure: string;
  date: Date;
  autoSchedule?: boolean;
  onClose: () => void;
  onSuccess: () => void;
};

export default function CreateCaseModal({ procedure, date, autoSchedule = false, onClose, onSuccess }: Readonly<CreateCaseModalProps>) {
  const { t } = useTranslations();
  const userSession = getUserSession();
  const isAdminLike = userSession?.role === 'admin' || userSession?.role === 'manager';
  const userCompanyId = userSession?.companyId;

  const [patientType, setPatientType] = useState<'existing' | 'new'>('new');
  const [selectedPatient, setSelectedPatient] = useState<string>('');
  const [patientSearch, setPatientSearch] = useState<string>('');
  const [patientFirstName, setPatientFirstName] = useState<string>('');
  const [patientLastName, setPatientLastName] = useState<string>('');
  const [patientBirthday, setPatientBirthday] = useState<string>('');
  const [selectedLab, setSelectedLab] = useState<string>('');
  const [selectedClinic, setSelectedClinic] = useState<string>('');
  const [selectedClinicId, setSelectedClinicId] = useState<string>('');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>('');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('');
  const [selectedTechnician, setSelectedTechnician] = useState<string>('');
  const [selectedTechnicianId, setSelectedTechnicianId] = useState<string>('');
  const [selectedProcedure, setSelectedProcedure] = useState<string>(() => (procedure && procedure !== 'New Case' ? procedure : ''));
  const [availableProcedures, setAvailableProcedures] = useState<string[]>([]);
  const [priority, setPriority] = useState<string>('normal');
  const [shadeGuide, setShadeGuide] = useState<string>('');
  const [materialType, setMaterialType] = useState<string>('');
  const [toothNumbersInput, setToothNumbersInput] = useState<string>('');
  const [estimatedCompletion, setEstimatedCompletion] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const { data: labsData, loading: labsLoading } = useQuery(GET_LABORATORIES);
  const { data: clinicsData, loading: clinicsLoading } = useQuery(GET_ALL_CLINICS);
  const { data: usersData, loading: usersLoading } = useQuery(GET_USERS_BY_COMPANY, {
    variables: { companyId: selectedCompanyId },
    skip: !selectedCompanyId, // Don't fetch until a clinic is selected
  });
  const { data: techData, loading: techLoading } = useQuery(GET_ALL_LAB_TECHNICIANS);
  const { data: patientsData, loading: patientsLoading } = useQuery(GET_PATIENTS, {
    variables: { 
      companyId: selectedCompanyId,
      search: patientSearch || undefined 
    },
    skip: patientType === 'new' || !selectedCompanyId,
  });
  
  const laboratories = labsData?.laboratories || [];
  const clinicLocations = clinicsData?.clinicLocations || [];
  const users = usersData?.users || [];
  const allUsers = techData?.users || [];
  const patients = patientsData?.patients || [];
  
  // Flatten all clinics from all companies
  const allClinics = clinicLocations.flatMap((location: any) => 
    location.clinics.map((clinic: any) => ({
      ...clinic,
      companyName: location.companyName,
      companyId: location.companyId
    }))
  );

  const visibleClinics = isAdminLike || !userCompanyId ? allClinics : allClinics.filter((clinic: any) => clinic.companyId === userCompanyId);

  // Filter users with dentist role only
  const doctors = users.filter((user: any) => user.role === 'dentist');

  // Filter users with lab_tech role only
  const technicians = allUsers.filter((user: any) => user.role === 'lab_tech');

  const [createLabCase, { loading }] = useMutation(CREATE_LAB_CASE, {
    onCompleted: () => {
      onSuccess();
    },
    onError: (err) => {
      setError(err.message);
    }
  });

  const applyClinicSelection = (clinicId: string) => {
    setSelectedClinicId(clinicId);

    const clinic = allClinics.find((c: any) => c.clinicId === clinicId);
    if (clinic) {
      setSelectedClinic(clinic.name);
      setSelectedCompanyId(clinic.companyId);
    } else {
      setSelectedClinic('');
      setSelectedCompanyId('');
    }

    setSelectedDoctor('');
    setSelectedDoctorId('');
  };

  // Default clinic for non-admin users to their company clinic.
  useEffect(() => {
    if (isAdminLike) return;
    if (!userCompanyId) return;
    if (selectedClinicId) return;
    if (visibleClinics.length === 0) return;

    applyClinicSelection(visibleClinics[0].clinicId);
  }, [isAdminLike, selectedClinicId, visibleClinics]);

  // Update available procedures when lab is selected
  useEffect(() => {
    const lab = selectedLab ? laboratories.find((l: any) => l.id === selectedLab) : undefined;
    const procedures = lab?.procedures?.map((p: any) => p.name) ?? [];
    setAvailableProcedures(procedures);

    if (procedures.length === 0) {
      if (selectedProcedure) setSelectedProcedure('');
      return;
    }

    if (selectedProcedure && procedures.includes(selectedProcedure)) return;
    if (procedure && procedure !== 'New Case' && procedures.includes(procedure)) {
      setSelectedProcedure(procedure);
      return;
    }

    setSelectedProcedure(procedures[0] ?? '');
  }, [selectedLab, laboratories, procedure, selectedProcedure]);

  // Auto-select a lab that supports the selected procedure.
  useEffect(() => {
    if (selectedLab) return;
    if (!procedure || procedure === 'New Case') return;
    if (laboratories.length === 0) return;

    const candidateLabs = laboratories.filter((lab: any) =>
      Array.isArray(lab?.procedures) && lab.procedures.some((p: any) => p?.name === procedure)
    );
    if (candidateLabs.length === 0) return;

    const companyForDefaults = selectedCompanyId || userCompanyId;
    const savedKey = companyForDefaults ? `ontime.defaultLab.${companyForDefaults}.${procedure}` : undefined;
    if (savedKey) {
      const savedLabId = globalThis.localStorage.getItem(savedKey);
      if (savedLabId && candidateLabs.some((lab: any) => lab.id === savedLabId)) {
        setSelectedLab(savedLabId);
        setSelectedProcedure(procedure);
        return;
      }
    }

    const bestLab = candidateLabs
      .map((lab: any) => {
        const capacity = lab.procedures?.find((p: any) => p?.name === procedure)?.dailyCapacity ?? 0;
        return { lab, capacity };
      })
      .sort((a: any, b: any) => {
        if (b.capacity !== a.capacity) return b.capacity - a.capacity;
        return String(a.lab?.name || '').localeCompare(String(b.lab?.name || ''));
      })[0]?.lab;

    if (bestLab?.id) {
      setSelectedLab(bestLab.id);
      setSelectedProcedure(procedure);
    }
  }, [laboratories, procedure, selectedLab, selectedCompanyId, userCompanyId]);

  // Persist the last selected lab for this company+procedure.
  useEffect(() => {
    if (!selectedLab) return;
    if (!selectedProcedure) return;
    const companyForDefaults = selectedCompanyId || userCompanyId;
    if (!companyForDefaults) return;
    globalThis.localStorage.setItem(`ontime.defaultLab.${companyForDefaults}.${selectedProcedure}`, selectedLab);
  }, [selectedLab, selectedCompanyId, selectedProcedure, userCompanyId]);

  const handleLabChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedLab(e.target.value);
  };

  const handleClinicChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    applyClinicSelection(e.target.value);
  };

  const handleDoctorChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const doctorId = e.target.value;
    setSelectedDoctorId(doctorId);
    
    // Find the selected doctor and get their name
    const doctor = doctors.find((d: any) => d.id === doctorId);
    if (doctor) {
      setSelectedDoctor(doctor.name);
    } else {
      setSelectedDoctor('');
    }
  };

  const handleTechnicianChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const technicianId = e.target.value;
    setSelectedTechnicianId(technicianId);
    
    // Find the selected technician and get their name
    const technician = technicians.find((t: any) => t.id === technicianId);
    if (technician) {
      setSelectedTechnician(technician.name);
    } else {
      setSelectedTechnician('');
    }
  };

  const formatDate = (d: Date) => d.toISOString().split('T')[0];

  const formatBirthday = (birthday: any) => {
    if (!birthday) return 'N/A';
    try {
      // Handle different date formats
      const date = new Date(birthday);
      if (Number.isNaN(date.getTime())) return 'Invalid Date';
      return date.toLocaleDateString();
    } catch {
      return 'Invalid Date';
    }
  };

  const steps = [
    { title: t('Patient'), description: t('Clinic and patient') },
    { title: t('Case Details'), description: t('Lab, procedure and doctor') },
    { title: t('Specifications'), description: t('Technical details and notes') },
    { title: t('Review'), description: t('Confirm and create') },
  ];
  const lastStep = steps.length - 1;

  const selectedLabObj = laboratories.find((l: any) => l.id === selectedLab);
  const selectedPatientObj = patientType === 'existing' ? patients.find((p: any) => p.id === selectedPatient) : undefined;
  const toothNumbers = toothNumbersInput.split(',').map((tooth) => tooth.trim()).filter(Boolean);

  // Returns the first problem that keeps the given step from being complete.
  // Required text, date and select fields are also checked natively by the browser.
  const validateStep = (step: number): string | null => {
    if (step === 0) {
      if (!selectedCompanyId) return t('Please select a clinic first');
      if (patientType === 'existing' && !selectedPatient) return t('Please select an existing patient');
    }
    if (step === 1) {
      if (!selectedLab) return t('Please select a laboratory');
      if (!selectedProcedure) return t('Please select a procedure');
      if (!selectedDoctorId) return t('Please select a doctor');
    }
    return null;
  };

  const goToStep = (step: number) => {
    setError(null);
    setCurrentStep(step);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const stepError = validateStep(currentStep);
    if (stepError) {
      setError(stepError);
      return;
    }

    if (currentStep < lastStep) {
      setCurrentStep(currentStep + 1);
      return;
    }

    // Final step: every earlier step must still be valid.
    for (let step = 0; step < lastStep; step += 1) {
      const message = validateStep(step);
      if (message) {
        setCurrentStep(step);
        setError(message);
        return;
      }
    }

    const labName = selectedLabObj ? selectedLabObj.name : '';

    // Get patient information based on type
    let patientInfo: any = {};
    if (patientType === 'existing') {
      if (selectedPatientObj) {
        patientInfo = {
          patientId: selectedPatientObj.id,
          patientFirstName: selectedPatientObj.firstName,
          patientLastName: selectedPatientObj.lastName,
          birthday: selectedPatientObj.birthday,
        };
      }
    } else {
      patientInfo = {
        patientFirstName: patientFirstName,
        patientLastName: patientLastName,
        birthday: patientBirthday,
      };
    }

    createLabCase({
      variables: {
        input: {
          companyId: selectedCompanyId,
          labId: selectedLab,
          lab: labName,
          clinicId: selectedClinicId,
          clinic: selectedClinic,
          ...patientInfo,
          reservationDate: autoSchedule ? undefined : formatDate(date),
          doctorId: selectedDoctorId,
          doctor: selectedDoctor,
          procedure: selectedProcedure,
          category: selectedProcedure,
          priority: priority || 'normal',
          shadeGuide: shadeGuide || undefined,
          materialType: materialType || undefined,
          notes: notes || undefined,
          toothNumbers: toothNumbers.length > 0 ? toothNumbers : undefined,
          estimatedCompletion: estimatedCompletion || undefined,
          technicianId: selectedTechnicianId || undefined,
          technician: selectedTechnician || undefined,
        },
      },
    });
  };

  const inputClass =
    'mt-1.5 w-full rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-primary-400/70 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed';

  const priorityLabels: Record<string, string> = {
    normal: t('Normal'),
    rush: t('Rush'),
    urgent: t('Urgent'),
  };

  const patientSummary = patientType === 'existing'
    ? selectedPatientObj
      ? `${selectedPatientObj.firstName} ${selectedPatientObj.lastName} (${formatBirthday(selectedPatientObj.birthday)})`
      : '-'
    : `${patientFirstName} ${patientLastName} (${patientBirthday ? formatBirthday(`${patientBirthday}T00:00:00`) : '-'})`;

  const reviewSections: { step: number; title: string; rows: [string, string][] }[] = [
    {
      step: 0,
      title: t('Patient'),
      rows: [
        [t('Clinic'), selectedClinic || '-'],
        [t('Patient'), patientSummary],
        [t('Patient Type'), patientType === 'existing' ? t('Existing Patient') : t('New Patient')],
      ],
    },
    {
      step: 1,
      title: t('Case Details'),
      rows: [
        [t('Lab'), selectedLabObj?.name || '-'],
        [t('Procedure/Category'), selectedProcedure || '-'],
        [t('Doctor'), selectedDoctor || '-'],
        [t('Priority'), priorityLabels[priority] ?? priority],
        [t('Reservation'), autoSchedule ? t('Auto-scheduled based on availability') : date.toLocaleDateString()],
      ],
    },
    {
      step: 2,
      title: t('Specifications'),
      rows: [
        [t('Shade Guide'), shadeGuide || '-'],
        [t('Material Type'), materialType || '-'],
        [t('Tooth Numbers'), toothNumbers.length > 0 ? toothNumbers.join(', ') : '-'],
        [t('Estimated Completion'), estimatedCompletion ? formatBirthday(`${estimatedCompletion}T00:00:00`) : '-'],
        [t('Technician'), selectedTechnician || '-'],
        [t('Notes'), notes || '-'],
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="relative flex w-full max-w-3xl max-h-[90vh] flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 sm:px-8 py-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold text-white">{t('Create Laboratory Case')}</h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              {autoSchedule ? t('Auto-scheduled based on availability') : date.toLocaleDateString()} - {procedure || t('New case')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="flex-shrink-0 rounded-full p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Stepper */}
        <nav aria-label={t('Progress')} className="border-b border-white/10 px-6 sm:px-8 py-4">
          <ol className="flex items-center gap-2">
            {steps.map((step, index) => {
              const isActive = index === currentStep;
              const isComplete = index < currentStep;
              return (
                <li key={step.title} className="flex flex-1 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => isComplete && goToStep(index)}
                    disabled={!isComplete}
                    aria-current={isActive ? 'step' : undefined}
                    className="flex min-w-0 items-center gap-2 text-left disabled:cursor-default"
                  >
                    <span
                      className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition ${
                        isActive
                          ? 'border-primary-400 bg-primary-500 text-slate-950'
                          : isComplete
                          ? 'border-primary-400/60 bg-primary-500/15 text-primary-200'
                          : 'border-white/15 text-slate-500'
                      }`}
                    >
                      {isComplete ? (
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span className="hidden min-w-0 sm:block">
                      <span className={`block truncate text-sm font-medium ${isActive ? 'text-white' : isComplete ? 'text-slate-300' : 'text-slate-500'}`}>
                        {step.title}
                      </span>
                      <span className="block truncate text-xs text-slate-500">{step.description}</span>
                    </span>
                  </button>
                  {index < lastStep && (
                    <span className={`h-px flex-1 ${isComplete ? 'bg-primary-400/60' : 'bg-white/10'}`} aria-hidden="true" />
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-sm text-slate-300 sm:hidden">
            {t('Step {current} of {total}', { current: currentStep + 1, total: steps.length })}: {steps[currentStep].title}
          </p>
        </nav>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto p-6 sm:p-8">
            {error && (
              <div role="alert" className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {error}
              </div>
            )}

            {currentStep === 0 && (
              <>
                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Clinic')} *</span>
                  <select
                    name="clinic"
                    required
                    value={selectedClinicId}
                    onChange={handleClinicChange}
                    disabled={clinicsLoading}
                    className={inputClass}
                  >
                    <option value="">{clinicsLoading ? t('Loading clinics...') : t('Select a clinic')}</option>
                    {visibleClinics.map((clinic: any) => (
                      <option key={clinic.clinicId} value={clinic.clinicId}>
                        {clinic.name} ({clinic.companyName})
                      </option>
                    ))}
                  </select>
                </label>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-slate-300">{t('Patient')} *</legend>
                  <div className="grid grid-cols-2 gap-3">
                    {(['new', 'existing'] as const).map((type) => (
                      <label
                        key={type}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                          patientType === type
                            ? 'border-primary-400/70 bg-primary-500/10 text-white'
                            : 'border-white/10 text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <input
                          type="radio"
                          name="patientType"
                          value={type}
                          checked={patientType === type}
                          onChange={() => setPatientType(type)}
                          className="h-4 w-4 text-primary-500"
                        />
                        {type === 'new' ? t('New Patient') : t('Existing Patient')}
                      </label>
                    ))}
                  </div>
                </fieldset>

                {patientType === 'existing' ? (
                  <div className="space-y-4">
                    <label className="block">
                      <span className="text-sm font-medium text-slate-300">{t('Search Patient')}</span>
                      <input
                        type="text"
                        value={patientSearch}
                        onChange={(e) => setPatientSearch(e.target.value)}
                        placeholder={t('Search by name, email, or phone...')}
                        disabled={!selectedCompanyId}
                        className={inputClass}
                      />
                      {!selectedCompanyId && (
                        <p className="mt-1 text-xs text-slate-500">{t('Please select a clinic first')}</p>
                      )}
                    </label>

                    <label className="block">
                      <span className="text-sm font-medium text-slate-300">{t('Select Patient')} *</span>
                      <select
                        value={selectedPatient}
                        onChange={(e) => setSelectedPatient(e.target.value)}
                        required
                        disabled={!selectedCompanyId || patientsLoading}
                        className={inputClass}
                      >
                        <option value="">
                          {!selectedCompanyId
                            ? t('Select clinic first')
                            : patientsLoading
                            ? t('Loading patients...')
                            : patients.length === 0
                            ? t('No patients found')
                            : t('Select a patient')}
                        </option>
                        {patients.map((patient: any) => (
                          <option key={patient.id} value={patient.id}>
                            {patient.firstName} {patient.lastName} - {formatBirthday(patient.birthday)}
                            {patient.email && ` - ${patient.email}`}
                          </option>
                        ))}
                      </select>
                    </label>

                    {selectedPatientObj && (
                      <div className="rounded-xl border border-primary-400/30 bg-primary-500/5 p-4">
                        <h4 className="mb-2 text-sm font-semibold text-primary-300">{t('Patient Details')}</h4>
                        <div className="space-y-1 text-sm text-slate-300">
                          <p><span className="text-slate-500">{t('Name')}:</span> {selectedPatientObj.firstName} {selectedPatientObj.lastName}</p>
                          <p><span className="text-slate-500">{t('Birthday')}:</span> {formatBirthday(selectedPatientObj.birthday)}</p>
                          {selectedPatientObj.email && <p><span className="text-slate-500">{t('Email')}:</span> {selectedPatientObj.email}</p>}
                          {selectedPatientObj.phone && <p><span className="text-slate-500">{t('Phone')}:</span> {selectedPatientObj.phone}</p>}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-slate-300">{t('First Name')} *</span>
                      <input
                        type="text"
                        name="patientFirstName"
                        value={patientFirstName}
                        onChange={(e) => setPatientFirstName(e.target.value)}
                        required
                        className={inputClass}
                        placeholder="John"
                      />
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-slate-300">{t('Last Name')} *</span>
                      <input
                        type="text"
                        name="patientLastName"
                        value={patientLastName}
                        onChange={(e) => setPatientLastName(e.target.value)}
                        required
                        className={inputClass}
                        placeholder="Doe"
                      />
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-slate-300">{t('Birthday')} *</span>
                      <input
                        type="date"
                        name="birthday"
                        value={patientBirthday}
                        onChange={(e) => setPatientBirthday(e.target.value)}
                        required
                        className={inputClass}
                      />
                    </label>
                  </div>
                )}
              </>
            )}

            {currentStep === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Lab')} *</span>
                  <select
                    name="lab"
                    required
                    value={selectedLab}
                    onChange={handleLabChange}
                    disabled={labsLoading}
                    className={inputClass}
                  >
                    <option value="">{labsLoading ? t('Loading...') : t('Select a laboratory')}</option>
                    {laboratories.map((lab: any) => (
                      <option key={lab.id} value={lab.id}>{lab.name}</option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Procedure/Category')} *</span>
                  <select
                    name="category"
                    required
                    value={selectedProcedure}
                    onChange={(e) => setSelectedProcedure(e.target.value)}
                    disabled={!selectedLab || availableProcedures.length === 0}
                    className={inputClass}
                  >
                    <option value="">
                      {!selectedLab
                        ? t('Select a lab first')
                        : availableProcedures.length === 0
                        ? t('No procedures configured')
                        : t('Select a procedure')}
                    </option>
                    {availableProcedures.map((proc) => (
                      <option key={proc} value={proc}>{proc}</option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Doctor')} *</span>
                  <select
                    name="doctor"
                    required
                    value={selectedDoctorId}
                    onChange={handleDoctorChange}
                    disabled={!selectedClinicId || usersLoading}
                    className={inputClass}
                  >
                    <option value="">
                      {!selectedClinicId
                        ? t('Select a clinic first')
                        : usersLoading
                        ? t('Loading doctors...')
                        : doctors.length === 0
                        ? t('No doctors found')
                        : t('Select a doctor')}
                    </option>
                    {doctors.map((doctor: any) => (
                      <option key={doctor.id} value={doctor.id}>
                        {doctor.name}
                      </option>
                    ))}
                  </select>
                </label>

                <fieldset>
                  <legend className="text-sm font-medium text-slate-300">{t('Priority')}</legend>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {Object.entries(priorityLabels).map(([value, label]) => (
                      <label
                        key={value}
                        className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm transition ${
                          priority === value
                            ? 'border-primary-400/70 bg-primary-500/10 text-white'
                            : 'border-white/10 text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <input
                          type="radio"
                          name="priority"
                          value={value}
                          checked={priority === value}
                          onChange={() => setPriority(value)}
                          className="sr-only"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            {currentStep === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Shade Guide')}</span>
                  <input
                    type="text"
                    name="shadeGuide"
                    value={shadeGuide}
                    onChange={(e) => setShadeGuide(e.target.value)}
                    className={inputClass}
                    placeholder="A2, B1, etc."
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Material Type')}</span>
                  <input
                    type="text"
                    name="materialType"
                    value={materialType}
                    onChange={(e) => setMaterialType(e.target.value)}
                    className={inputClass}
                    placeholder="Zirconia, E-max, etc."
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Tooth Numbers')}</span>
                  <input
                    type="text"
                    name="toothNumbers"
                    value={toothNumbersInput}
                    onChange={(e) => setToothNumbersInput(e.target.value)}
                    className={inputClass}
                    placeholder="8, 9, 10"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-300">{t('Estimated Completion')}</span>
                  <input
                    type="date"
                    name="estimatedCompletion"
                    value={estimatedCompletion}
                    onChange={(e) => setEstimatedCompletion(e.target.value)}
                    className={inputClass}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-sm font-medium text-slate-300">{t('Technician')}</span>
                  <select
                    name="technician"
                    value={selectedTechnicianId}
                    onChange={handleTechnicianChange}
                    disabled={techLoading}
                    className={inputClass}
                  >
                    <option value="">
                      {techLoading
                        ? t('Loading technicians...')
                        : technicians.length === 0
                        ? t('No technicians found')
                        : t('Select a technician (optional)')}
                    </option>
                    {technicians.map((tech: any) => (
                      <option key={tech.id} value={tech.id}>
                        {tech.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-sm font-medium text-slate-300">{t('Notes')}</span>
                  <textarea
                    name="notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={`${inputClass} resize-none`}
                    placeholder="Special instructions or notes..."
                  />
                </label>
              </div>
            )}

            {currentStep === 3 && (
              <div className="space-y-4">
                {reviewSections.map((section) => (
                  <section key={section.step} className="rounded-2xl border border-white/10 bg-slate-950/40 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-semibold uppercase tracking-wide text-primary-200">{section.title}</h3>
                      <button
                        type="button"
                        onClick={() => goToStep(section.step)}
                        className="text-xs font-semibold text-primary-300 transition hover:text-primary-200"
                      >
                        {t('Edit')}
                      </button>
                    </div>
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {section.rows.map(([label, value]) => (
                        <div key={label} className="min-w-0">
                          <dt className="text-xs text-slate-500">{label}</dt>
                          <dd className="break-words text-slate-200">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col-reverse gap-3 border-t border-white/10 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <button
              type="button"
              onClick={currentStep === 0 ? onClose : () => goToStep(currentStep - 1)}
              className="rounded-xl border border-white/10 px-6 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-white/20 hover:text-white"
            >
              {currentStep === 0 ? t('Cancel') : t('Back')}
            </button>
            <button
              key={currentStep === lastStep ? 'create' : 'next'}
              type="submit"
              disabled={loading}
              className="rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-primary-400 disabled:opacity-50"
            >
              {currentStep < lastStep ? t('Next') : loading ? t('Creating...') : t('Create Case')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
