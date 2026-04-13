/**
 * ============================================
 * VALIDATION - Validierungsregeln für Formulare
 * ============================================
 * 
 * Diese Regeln entsprechen den Backend-Validierungen (@Size, @NotBlank, etc.)
 * und werden im Frontend für:
 * - Input maxlength/pattern Attribute
 * - Validierungsmeldungen
 * - Pre-Submit Checks
 * 
 * Format jedes Feldes:
 * {
 *   min: number (optional - Minimum Länge)
 *   max: number (optional - Maximum Länge)
 *   required: boolean (optional - Feld erforderlich)
 *   pattern: string (optional - Regex oder vordefiniertes Pattern)
 *   message: string (optional - Custom Fehlermeldung)
 * }
 */

export const VALIDATION_RULES = {
  /**
   * COMPANY - Firmen-Validierungsregeln
   * Entspricht: Company.java Entity mit @Size, @NotBlank, @Email
   */
  company: {
    // Name: erforderlich, 1-100 Zeichen
    name: {
      min: 1,
      max: 100,
      required: true,
      message: 'Name muss 1-100 Zeichen sein',
    },
    // Summary: optional, max 5000 Zeichen
    summary: {
      max: 5000,
      message: 'Zusammenfassung: max. 5000 Zeichen',
    },
    // URL: optional, max 500 Zeichen
    url: {
      max: 500,
      message: 'Website-URL: max. 500 Zeichen',
    },
    // Jobs URL: optional, max 500 Zeichen
    urlJobs: {
      max: 500,
      message: 'Job-URL: max. 500 Zeichen',
    },
    // Email: optional, max 150 Zeichen, muss gültiges Email-Format sein
    mail: {
      max: 150,
      pattern: 'email',
      message: 'E-Mail: gültiges Format erforderlich, max. 150 Zeichen',
    },
    // Ansprechpartner Email: optional, max 100 Zeichen
    mailPerson: {
      max: 100,
      message: 'Ansprechpartner (Email): max. 100 Zeichen',
    },
    // Telefon: optional, max 25 Zeichen
    tel: {
      max: 25,
      message: 'Telefon: max. 25 Zeichen',
    },
    // Ansprechpartner Telefon: optional, max 100 Zeichen
    telPerson: {
      max: 100,
      message: 'Ansprechpartner (Tel): max. 100 Zeichen',
    },
  },

  /**
   * ADDRESS - Adress-Validierungsregeln
   * Entspricht: Address.java Entity
   */
  address: {
    // Straße: optional, max 100 Zeichen
    street: {
      max: 100,
      message: 'Straße: max. 100 Zeichen',
    },
    // Hausnummer: optional, max 25 Zeichen
    number: {
      max: 25,
      message: 'Hausnummer: max. 25 Zeichen',
    },
    // PLZ: optional, max 10 Zeichen
    postcode: {
      max: 10,
      message: 'Postleitzahl: max. 10 Zeichen',
    },
    // Stadt: erforderlich, max 100 Zeichen
    city: {
      required: true,
      max: 100,
      message: 'Stadt ist erforderlich, max. 100 Zeichen',
    },
    // Land: optional, max 100 Zeichen
    country: {
      max: 100,
      message: 'Land: max. 100 Zeichen',
    },
  },

  /**
   * JOB - Job-Validierungsregeln
   * Entspricht: Job.java Entity
   */
  job: {
    // Source/Jobtitel: erforderlich, max 255 Zeichen
    source: {
      required: true,
      max: 255,
      message: 'Jobtitel ist erforderlich, max. 255 Zeichen',
    },
    // Features/Skills: optional, max 500 Zeichen
    features: {
      max: 500,
      message: 'Skills/Features: max. 500 Zeichen',
    },
    // Notizen: optional, max 1000 Zeichen
    notes: {
      max: 1000,
      message: 'Notizen: max. 1000 Zeichen',
    },
  },

  /**
   * TIMELINE/COMMUNICATION - Kommunikations-Validierungsregeln
   * Entspricht: Timeline.java bzw. Communication.java Entity
   */
  communication: {
    // Person: optional, max 255 Zeichen
    person: {
      max: 255,
      message: 'Kontaktperson: max. 255 Zeichen',
    },
    // Details: optional, max 2000 Zeichen (längerer Text)
    details: {
      max: 2000,
      message: 'Details: max. 2000 Zeichen',
    },
    // Datum: erforderlich, muss gültiges Datum sein
    date: {
      required: true,
      message: 'Datum ist erforderlich',
    },
    // Ergebnis/Outcome: optional, max 1000 Zeichen
    outcome: {
      max: 1000,
      message: 'Ergebnis: max. 1000 Zeichen',
    },
  },
};

/**
 * Helper-Funktion: Validiere ein Feld basierend auf den Regeln
 * 
 * Beispiel:
 * validateField('company', 'name', 'My Company Name')
 * → { valid: true } oder { valid: false, error: 'Name muss 1-255 Zeichen sein' }
 */
export const validateField = (category, fieldName, value) => {
  const rule = VALIDATION_RULES[category]?.[fieldName];

  if (!rule) {
    // Keine Regel definiert → immer valid
    return { valid: true };
  }

  // Prüfe: required
  if (rule.required && (!value || value.trim() === '')) {
    return { valid: false, error: rule.message || 'Dieses Feld ist erforderlich' };
  }

  // Wenn leer und nicht required, dann ok
  if (!value || value === '') {
    return { valid: true };
  }

  // Prüfe: min Länge
  if (rule.min && value.length < rule.min) {
    return {
      valid: false,
      error: rule.message || `Minimum ${rule.min} Zeichen erforderlich`,
    };
  }

  // Prüfe: max Länge
  if (rule.max && value.length > rule.max) {
    return {
      valid: false,
      error: rule.message || `Maximum ${rule.max} Zeichen erlaubt`,
    };
  }

  // Prüfe: pattern
  if (rule.pattern) {
    const patterns = {
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      phone: /^[\d\s+\-().]+$/,
      number: /^\d+$/,
    };

    const regex = patterns[rule.pattern];
    if (regex && !regex.test(value)) {
      return {
        valid: false,
        error: rule.message || `Ungültiges Format für ${fieldName}`,
      };
    }
  }

  return { valid: true };
};

/**
 * Helper: Gib maxlength für input element zurück
 * Beispiel: getMaxLength('company', 'name') → 255
 */
export const getMaxLength = (category, fieldName) => {
  return VALIDATION_RULES[category]?.[fieldName]?.max || undefined;
};
