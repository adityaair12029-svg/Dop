import {
  ACTION_CATALOG,
  CONSEQUENTIAL_ACTIONS,
  PLATFORM_CAPABILITIES,
  type ActionName,
  type ActiveViewerContext,
  type CommandCatalogItem,
  type DopeAction,
  type DopePlatform,
} from './actions';

export type CommandRiskClass = 'class_a_routine' | 'class_b_sensitive' | 'class_c_high_impact';

export type CommandCapabilityAvailability =
  | 'available'
  | 'permission_required'
  | 'not_configured'
  | 'offline'
  | 'unsupported';

export type CommandVerificationState = 'COMPLETED' | 'UNVERIFIED' | 'FAILED' | 'AWAITING_APPROVAL';

export interface UniversalCommandDefinition extends CommandCatalogItem {
  commandId: string;
  name: string;
  riskClass: CommandRiskClass;
  requiresApproval: boolean;
  inputSchema: string[];
  requiredIntegrations?: string[];
}

export interface CommandExecutionRecord {
  commandId: string;
  rawInput: string;
  normalizedInput: string;
  action: DopeAction;
  riskClass: CommandRiskClass;
  requiresApproval: boolean;
  verificationState: CommandVerificationState;
  ambiguityReason?: string;
  resolvedReferenceNote?: string;
  spokenResponse: string;
  aiSource: 'gemini' | 'offline_fallback' | 'universal_registry';
  timestamp: string;
}

const SENSITIVE_ACTIONS: ReadonlySet<ActionName> = new Set<ActionName>([
  'read_emails',
  'open_approved_path',
  'web_workflow',
]);

export function classifyCommandRisk(actionName: ActionName): CommandRiskClass {
  if (CONSEQUENTIAL_ACTIONS.has(actionName)) {
    return 'class_c_high_impact';
  }
  if (SENSITIVE_ACTIONS.has(actionName)) {
    return 'class_b_sensitive';
  }
  return 'class_a_routine';
}

/**
 * Deterministic policy evaluation that enforces approval boundaries
 * regardless of prompt instructions or conversational phrasing.
 */
export function evaluateCommandPolicy(
  actionName: ActionName,
  options?: { remoteUnapproved?: boolean }
): {
  riskClass: CommandRiskClass;
  requiresApproval: boolean;
  policyReason: string;
} {
  const riskClass = classifyCommandRisk(actionName);
  if (riskClass === 'class_c_high_impact') {
    return {
      riskClass,
      requiresApproval: true,
      policyReason: `High-impact action "${actionName}" always requires explicit user confirmation before execution.`,
    };
  }
  if (options?.remoteUnapproved && riskClass === 'class_b_sensitive') {
    return {
      riskClass,
      requiresApproval: true,
      policyReason: `Sensitive action "${actionName}" targeting an unapproved remote device requires confirmation.`,
    };
  }
  return {
    riskClass,
    requiresApproval: false,
    policyReason:
      riskClass === 'class_b_sensitive'
        ? `Sensitive read/workflow action "${actionName}" logged to command ledger.`
        : `Routine action "${actionName}" cleared for immediate execution.`,
  };
}

const HINGLISH_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/\b(?:niche|neeche)\s+scroll(?:\s+(?:karo|jao))?\b|\b(?:niche|neeche)\s+(?:karo|jao)\b/gi, 'scroll down'],
  [/\b(?:upar|oopar)\s+scroll(?:\s+(?:karo|jao))?\b|\b(?:upar|oopar)\s+(?:karo|jao)\b/gi, 'scroll up'],
  [/\b(?:agla|next)\s+tab\b/gi, 'switch to the next tab'],
  [/\b(?:pichla|previous)\s+tab\b/gi, 'switch to the previous tab'],
  [/\b(?:awaz|volume)\s+(?:badhao|tez karo|zyada karo)\b/gi, 'increase volume'],
  [/\b(?:awaz|volume)\s+(?:kam karo|ghatao)\b/gi, 'decrease volume'],
  [/\b(?:gaana|music)\s+(?:roko|pause karo|band karo)\b/gi, 'pause the music'],
  [/\b(?:gaana|music)\s+(?:chalao|play karo)\b/gi, 'play the music'],
  [/\bchrome\s+kholo\b/gi, 'open Chrome'],
  [/\byoutube\s+kholo\b/gi, 'open YouTube'],
  [/\bgoogle\s+kholo\b/gi, 'open Google'],
  [/\bgmail\s+(?:check karo|kholo|dikhao)\b/gi, 'check my unread emails'],
  [/\bsunna\s+band\s+karo\b/gi, 'stop listening'],
  [/\bpage\s+(\d+)\s+(?:kholo|pe jao)\b/gi, 'go to page $1'],
];

export function normalizeCommandInput(raw: string): string {
  let out = raw.trim().replace(/\s+/g, ' ');
  for (const [pattern, replacement] of HINGLISH_NORMALIZATIONS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function resolveContextualReferences(
  input: string,
  recentContext?: {
    lastTarget?: string;
    lastApp?: string;
    lastDeviceName?: string;
  }
): { resolvedText: string; referenceNote?: string } {
  if (!recentContext) {
    return { resolvedText: input };
  }
  let resolved = input;
  const notes: string[] = [];

  if (/\b(?:my laptop|this laptop|my pc|desktop companion)\b/i.test(resolved) && recentContext.lastDeviceName) {
    resolved = resolved.replace(
      /\b(?:my laptop|this laptop|my pc)\b/gi,
      recentContext.lastDeviceName
    );
    notes.push(`Device reference -> ${recentContext.lastDeviceName}`);
  }

  if (/\b(?:open it|reload it|close it|open that)\b/i.test(resolved) && recentContext.lastTarget) {
    resolved = resolved.replace(/\b(?:it|that)\b/gi, recentContext.lastTarget);
    notes.push(`Target reference -> ${recentContext.lastTarget}`);
  } else if (/\b(?:open that app|minimize that)\b/i.test(resolved) && recentContext.lastApp) {
    resolved = resolved.replace(/\b(?:that app|that)\b/gi, recentContext.lastApp);
    notes.push(`App reference -> ${recentContext.lastApp}`);
  }

  return {
    resolvedText: resolved,
    referenceNote: notes.length > 0 ? notes.join(' · ') : undefined,
  };
}

export function detectCommandAmbiguity(action: DopeAction): {
  ambiguous: boolean;
  clarificationQuestion?: string;
} {
  if (action.action === 'clarify') {
    return {
      ambiguous: true,
      clarificationQuestion: 'Please clarify what action, website, or app you would like ELDORADO X to run.',
    };
  }
  if (action.action === 'send_email') {
    const to = action.parameters?.to?.trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return {
        ambiguous: true,
        clarificationQuestion: 'Which recipient email address should I send this email to?',
      };
    }
  }
  if (action.action === 'delete_file' && !action.target?.trim()) {
    return {
      ambiguous: true,
      clarificationQuestion: 'Which exact file name inside your approved folder should be prepared for deletion?',
    };
  }
  return { ambiguous: false };
}

export function getUniversalCommandCatalog(): UniversalCommandDefinition[] {
  return ACTION_CATALOG.map((item) => {
    const riskClass = classifyCommandRisk(item.action);
    const schema: string[] = [];
    if (item.action === 'open_url' || item.action === 'open_app' || item.action === 'open_approved_path') {
      schema.push('target');
    }
    if (item.action === 'send_email') {
      schema.push('to', 'subject', 'body');
    }
    if (item.action === 'pdf_navigate_page') {
      schema.push('page | direction');
    }
    if (item.action === 'scroll' || item.action === 'zoom') {
      schema.push('direction');
    }
    if (item.action === 'web_search') {
      schema.push('query');
    }

    return {
      ...item,
      commandId: item.id,
      name: item.action.replace(/_/g, ' '),
      riskClass,
      requiresApproval: riskClass === 'class_c_high_impact' || item.requires_confirmation,
      inputSchema: schema,
      requiredIntegrations:
        item.action === 'read_emails' || item.action === 'send_email' ? ['google_workspace'] : undefined,
    };
  });
}

export function inspectCapabilityAvailability(
  command: UniversalCommandDefinition,
  env: {
    activePlatform: DopePlatform;
    companionConnected: boolean;
    extensionConnected: boolean;
    hasGmailToken: boolean;
    connectedIntegrations?: string[];
  }
): { availability: CommandCapabilityAvailability; reason: string } {
  const supportedOnActive = PLATFORM_CAPABILITIES[env.activePlatform]?.has(command.action) ?? false;
  if (!supportedOnActive && !command.supported_platforms.includes(env.activePlatform)) {
    return {
      availability: 'unsupported',
      reason: `Not available on ${env.activePlatform}. Supported: ${command.supported_platforms.join(', ')}.`,
    };
  }

  if (
    (command.action === 'read_emails' || command.action === 'send_email') &&
    !env.hasGmailToken &&
    !(env.connectedIntegrations ?? []).includes('google_workspace')
  ) {
    return {
      availability: 'permission_required',
      reason: 'Requires Google Sign-In with Gmail scopes before reading or sending mail.',
    };
  }

  if (
    command.implementation_status === 'implemented_companion' &&
    !env.companionConnected &&
    !env.extensionConnected &&
    ['windows', 'macos', 'linux'].includes(env.activePlatform)
  ) {
    return {
      availability: 'offline',
      reason: `Desktop Companion for ${env.activePlatform} is currently offline.`,
    };
  }

  if (command.action === 'switch_tab' && env.activePlatform === 'web' && !env.extensionConnected) {
    return {
      availability: 'not_configured',
      reason: 'Install and enable the ELDORADO X Chrome/Edge extension for browser-wide tab control.',
    };
  }

  return {
    availability: 'available',
    reason: 'Ready on current environment.',
  };
}

export function discoverCapabilitiesForContext(context: ActiveViewerContext): {
  supportedCount: number;
  actions: ActionName[];
} {
  const set = PLATFORM_CAPABILITIES[context.platform] ?? new Set<ActionName>();
  return {
    supportedCount: set.size,
    actions: Array.from(set),
  };
}
