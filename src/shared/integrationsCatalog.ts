export type ConnectorAuthType =
  | 'oauth2'
  | 'api_key'
  | 'bot_token'
  | 'connection_string'
  | 'mcp'
  | 'openapi';

export type ConnectorStatus =
  | 'CONNECTED'
  | 'NOT_CONNECTED'
  | 'CONFIGURATION_REQUIRED'
  | 'TOKEN_EXPIRED'
  | 'REVOKED'
  | 'ERROR';

export type IntegrationCategory =
  | 'Email & Calendar'
  | 'Cloud Storage & Docs'
  | 'Team Chat & Messaging'
  | 'Code & Version Control'
  | 'Issue Tracking & Agile'
  | 'CRM & Revenue'
  | 'E-Commerce'
  | 'Databases & Backend'
  | 'Cloud & Edge Hosting'
  | 'Monitoring & Telemetry'
  | 'Automation & Workflows'
  | 'Video & Voice Calls'
  | 'Media & Social'
  | 'Smart Home & IoT'
  | 'Open Standards & APIs';

export interface IntegrationProviderSpec {
  id: string;
  name: string;
  category: IntegrationCategory;
  authType: ConnectorAuthType;
  description: string;
  envKeys: string[];
  oauthSupported: boolean;
  scopes: string[];
  operations: string[];
  riskTier: 'read_safe' | 'mixed' | 'approval_gated';
  honestNote: string;
  docsUrl: string;
}

export interface NormalizedEmailRecord {
  provider: string;
  id: string;
  subject: string;
  from: string;
  receivedAt: string;
  snippet: string;
  unread: boolean;
}

export interface NormalizedCalendarEvent {
  provider: string;
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  location?: string;
}

export interface NormalizedFileRecord {
  provider: string;
  id: string;
  name: string;
  mimeType: string;
  updatedAt: string;
  webUrl?: string;
}

export const GLOBAL_INTEGRATIONS_CATALOG: IntegrationProviderSpec[] = [
  // Email & Calendar + Cloud Storage & Docs
  {
    id: 'google_workspace',
    name: 'Google Workspace (Gmail, Calendar, Drive, Docs)',
    category: 'Email & Calendar',
    authType: 'oauth2',
    description: 'Read unread inbox threads, schedule events, and search Drive documents with explicit user consent.',
    envKeys: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/calendar.readonly', 'https://www.googleapis.com/auth/drive.metadata.readonly'],
    operations: ['list_emails', 'list_events', 'list_files', 'send_email'],
    riskTier: 'mixed',
    honestNote: 'Also supported directly via Google Sign-In on the Console for Gmail reading and approved sending.',
    docsUrl: 'https://console.cloud.google.com/apis/credentials',
  },
  {
    id: 'microsoft_365',
    name: 'Microsoft 365 (Outlook Mail, Calendar, OneDrive, To Do)',
    category: 'Email & Calendar',
    authType: 'oauth2',
    description: 'Connect Outlook mail, Microsoft Graph calendar events, and OneDrive files through Microsoft Entra OAuth 2.0.',
    envKeys: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['offline_access', 'User.Read', 'Mail.Read', 'Calendars.Read', 'Files.Read'],
    operations: ['list_emails', 'list_events', 'list_files', 'create_todo'],
    riskTier: 'mixed',
    honestNote: 'Requires Azure App Registration credentials in server Secrets.',
    docsUrl: 'https://portal.azure.com/',
  },
  // Code & Version Control
  {
    id: 'github',
    name: 'GitHub',
    category: 'Code & Version Control',
    authType: 'oauth2',
    description: 'Inspect repositories, issues, pull requests, and workflow runs via GitHub OAuth 2.0.',
    envKeys: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['read:user', 'repo'],
    operations: ['list_repos', 'list_issues', 'create_issue'],
    riskTier: 'mixed',
    honestNote: 'Creating issues or commenting pauses for explicit approval.',
    docsUrl: 'https://github.com/settings/developers',
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    category: 'Code & Version Control',
    authType: 'oauth2',
    description: 'Inspect GitLab projects, merge requests, and CI pipelines.',
    envKeys: ['GITLAB_CLIENT_ID', 'GITLAB_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['read_user', 'read_api'],
    operations: ['list_projects', 'list_merge_requests'],
    riskTier: 'read_safe',
    honestNote: 'Requires GitLab OAuth application credentials in server Secrets.',
    docsUrl: 'https://gitlab.com/-/user_settings/applications',
  },
  {
    id: 'bitbucket',
    name: 'Bitbucket Cloud',
    category: 'Code & Version Control',
    authType: 'oauth2',
    description: 'Read repositories and pull requests inside Atlassian Bitbucket.',
    envKeys: ['BITBUCKET_CLIENT_ID', 'BITBUCKET_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['account', 'repository'],
    operations: ['list_repos', 'list_pull_requests'],
    riskTier: 'read_safe',
    honestNote: 'Configure Bitbucket OAuth credentials to enable repository sync.',
    docsUrl: 'https://developer.atlassian.com/cloud/bitbucket/',
  },
  // Team Chat & Messaging
  {
    id: 'slack',
    name: 'Slack',
    category: 'Team Chat & Messaging',
    authType: 'oauth2',
    description: 'List Slack channels, read recent updates, and send confirmation-gated channel messages.',
    envKeys: ['SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['channels:read', 'users:read', 'chat:write'],
    operations: ['list_channels', 'post_message'],
    riskTier: 'mixed',
    honestNote: 'Outbound Slack messages require explicit confirmation before posting.',
    docsUrl: 'https://api.slack.com/apps',
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'Team Chat & Messaging',
    authType: 'oauth2',
    description: 'Read Discord user identity and guilds via official Discord OAuth 2.0.',
    envKeys: ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['identify', 'guilds'],
    operations: ['get_profile', 'list_guilds'],
    riskTier: 'read_safe',
    honestNote: 'Uses official Discord OAuth 2.0 endpoints.',
    docsUrl: 'https://discord.com/developers/applications',
  },
  {
    id: 'telegram_bot',
    name: 'Telegram Bot API',
    category: 'Team Chat & Messaging',
    authType: 'bot_token',
    description: 'Send notifications and read updates strictly through your own Telegram Bot token.',
    envKeys: ['TELEGRAM_BOT_TOKEN'],
    oauthSupported: false,
    scopes: ['bot:getMe', 'bot:getUpdates', 'bot:sendMessage'],
    operations: ['bot_info', 'get_updates', 'send_message'],
    riskTier: 'approval_gated',
    honestNote: 'Official Telegram Bot API only — does not access personal Telegram account chats.',
    docsUrl: 'https://core.telegram.org/bots/api',
  },
  {
    id: 'whatsapp_business',
    name: 'WhatsApp Business Platform',
    category: 'Team Chat & Messaging',
    authType: 'api_key',
    description: 'Send approved template messages through Meta WhatsApp Business Cloud API.',
    envKeys: ['WHATSAPP_CLOUD_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
    oauthSupported: false,
    scopes: ['whatsapp_business_messaging'],
    operations: ['send_template_message'],
    riskTier: 'approval_gated',
    honestNote: 'Meta Business Cloud API only (approved templates and registered business phone number ID required; not consumer personal WhatsApp).',
    docsUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api',
  },
  {
    id: 'twilio',
    name: 'Twilio SMS & Voice',
    category: 'Team Chat & Messaging',
    authType: 'api_key',
    description: 'Dispatch confirmation-gated SMS notifications using Twilio REST credentials.',
    envKeys: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN'],
    oauthSupported: false,
    scopes: ['messages:write'],
    operations: ['send_sms'],
    riskTier: 'approval_gated',
    honestNote: 'Outbound SMS requires explicit user approval.',
    docsUrl: 'https://www.twilio.com/docs/usage/api',
  },
  // Video & Voice Calls
  {
    id: 'zoom',
    name: 'Zoom Meetings',
    category: 'Video & Voice Calls',
    authType: 'oauth2',
    description: 'View upcoming Zoom meetings and generate meeting links via OAuth 2.0.',
    envKeys: ['ZOOM_CLIENT_ID', 'ZOOM_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['meeting:read', 'user:read'],
    operations: ['list_meetings', 'create_meeting'],
    riskTier: 'mixed',
    honestNote: 'Requires a Zoom OAuth App registered in Zoom App Marketplace.',
    docsUrl: 'https://marketplace.zoom.us/',
  },
  // Notes & Docs + Issue Tracking
  {
    id: 'notion',
    name: 'Notion',
    category: 'Cloud Storage & Docs',
    authType: 'oauth2',
    description: 'Search pages, inspect databases, and append verified notes to Notion workspaces.',
    envKeys: ['NOTION_CLIENT_ID', 'NOTION_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['read', 'insert'],
    operations: ['search_pages', 'create_page'],
    riskTier: 'mixed',
    honestNote: 'Uses HTTP Basic client authentication during server-side OAuth token exchange.',
    docsUrl: 'https://www.notion.so/my-integrations',
  },
  {
    id: 'atlassian_jira',
    name: 'Jira Software',
    category: 'Issue Tracking & Agile',
    authType: 'oauth2',
    description: 'Search Jira issues and inspect sprint backlogs via Atlassian OAuth 2.0 (3LO).',
    envKeys: ['ATLASSIAN_CLIENT_ID', 'ATLASSIAN_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['read:jira-work', 'write:jira-work', 'offline_access'],
    operations: ['search_issues', 'create_issue'],
    riskTier: 'mixed',
    honestNote: 'Issue creation requires confirmation.',
    docsUrl: 'https://developer.atlassian.com/console/myapps/',
  },
  {
    id: 'confluence',
    name: 'Atlassian Confluence',
    category: 'Cloud Storage & Docs',
    authType: 'oauth2',
    description: 'Search wiki spaces and engineering docs in Atlassian Confluence Cloud.',
    envKeys: ['ATLASSIAN_CLIENT_ID', 'ATLASSIAN_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['read:confluence-content.all'],
    operations: ['search_pages'],
    riskTier: 'read_safe',
    honestNote: 'Shares Atlassian 3LO OAuth credentials with Jira when configured.',
    docsUrl: 'https://developer.atlassian.com/console/myapps/',
  },
  {
    id: 'linear',
    name: 'Linear',
    category: 'Issue Tracking & Agile',
    authType: 'oauth2',
    description: 'Inspect Linear issues, cycles, and team roadmaps via GraphQL + OAuth 2.0.',
    envKeys: ['LINEAR_CLIENT_ID', 'LINEAR_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['read', 'issues:create'],
    operations: ['list_issues', 'create_issue'],
    riskTier: 'mixed',
    honestNote: 'Requires Linear OAuth application credentials in server Secrets.',
    docsUrl: 'https://linear.app/settings/api',
  },
  {
    id: 'trello',
    name: 'Trello',
    category: 'Issue Tracking & Agile',
    authType: 'api_key',
    description: 'View Trello boards and lists or add cards with explicit approval.',
    envKeys: ['TRELLO_API_KEY', 'TRELLO_TOKEN'],
    oauthSupported: false,
    scopes: ['read', 'write'],
    operations: ['list_boards', 'create_card'],
    riskTier: 'mixed',
    honestNote: 'Uses server-side API key + token stored in encrypted vault.',
    docsUrl: 'https://developer.atlassian.com/cloud/trello/',
  },
  {
    id: 'asana',
    name: 'Asana',
    category: 'Issue Tracking & Agile',
    authType: 'oauth2',
    description: 'Sync Asana projects and task assignments.',
    envKeys: ['ASANA_CLIENT_ID', 'ASANA_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['default'],
    operations: ['list_tasks'],
    riskTier: 'read_safe',
    honestNote: 'Configure Asana client credentials to activate connector.',
    docsUrl: 'https://developers.asana.com/',
  },
  {
    id: 'monday',
    name: 'Monday.com',
    category: 'Issue Tracking & Agile',
    authType: 'api_key',
    description: 'Query Monday.com workboards and status columns.',
    envKeys: ['MONDAY_API_TOKEN'],
    oauthSupported: false,
    scopes: ['boards:read'],
    operations: ['list_boards'],
    riskTier: 'read_safe',
    honestNote: 'Server-side GraphQL API token connector.',
    docsUrl: 'https://developer.monday.com/',
  },
  // CRM & Revenue + E-Commerce
  {
    id: 'salesforce',
    name: 'Salesforce CRM',
    category: 'CRM & Revenue',
    authType: 'oauth2',
    description: 'Query accounts, contacts, and open opportunities in Salesforce.',
    envKeys: ['SALESFORCE_CLIENT_ID', 'SALESFORCE_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['api', 'refresh_token'],
    operations: ['query_records'],
    riskTier: 'read_safe',
    honestNote: 'Requires Connected App OAuth credentials.',
    docsUrl: 'https://developer.salesforce.com/',
  },
  {
    id: 'hubspot',
    name: 'HubSpot CRM',
    category: 'CRM & Revenue',
    authType: 'oauth2',
    description: 'Inspect HubSpot contacts, deals, and tickets.',
    envKeys: ['HUBSPOT_CLIENT_ID', 'HUBSPOT_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['crm.objects.contacts.read', 'crm.objects.deals.read'],
    operations: ['list_contacts', 'list_deals'],
    riskTier: 'read_safe',
    honestNote: 'Requires HubSpot developer app credentials.',
    docsUrl: 'https://developers.hubspot.com/',
  },
  {
    id: 'zoho_crm',
    name: 'Zoho CRM',
    category: 'CRM & Revenue',
    authType: 'oauth2',
    description: 'Sync leads and tasks from Zoho CRM modules.',
    envKeys: ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['ZohoCRM.modules.READ'],
    operations: ['list_leads'],
    riskTier: 'read_safe',
    honestNote: 'Configure Zoho API Console client credentials.',
    docsUrl: 'https://www.zoho.com/crm/developer/',
  },
  {
    id: 'shopify',
    name: 'Shopify Admin',
    category: 'E-Commerce',
    authType: 'api_key',
    description: 'Inspect recent Shopify orders and inventory status.',
    envKeys: ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_ADMIN_TOKEN'],
    oauthSupported: false,
    scopes: ['read_orders', 'read_products'],
    operations: ['list_orders', 'list_products'],
    riskTier: 'read_safe',
    honestNote: 'Read-only order and inventory inspection by default.',
    docsUrl: 'https://shopify.dev/docs/api/admin-rest',
  },
  // Cloud Storage & Databases
  {
    id: 'dropbox',
    name: 'Dropbox',
    category: 'Cloud Storage & Docs',
    authType: 'oauth2',
    description: 'Browse Dropbox folders and file metadata via OAuth 2.0.',
    envKeys: ['DROPBOX_CLIENT_ID', 'DROPBOX_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['files.metadata.read'],
    operations: ['list_folder'],
    riskTier: 'read_safe',
    honestNote: 'Read-only metadata scope by default.',
    docsUrl: 'https://www.dropbox.com/developers/apps',
  },
  {
    id: 'box',
    name: 'Box',
    category: 'Cloud Storage & Docs',
    authType: 'oauth2',
    description: 'Inspect enterprise Box folders and shared files.',
    envKeys: ['BOX_CLIENT_ID', 'BOX_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['root_readonly'],
    operations: ['list_items'],
    riskTier: 'read_safe',
    honestNote: 'Requires Box Developer app credentials.',
    docsUrl: 'https://developer.box.com/',
  },
  {
    id: 'airtable',
    name: 'Airtable',
    category: 'Databases & Backend',
    authType: 'oauth2',
    description: 'Read structured records from Airtable bases.',
    envKeys: ['AIRTABLE_API_TOKEN'],
    oauthSupported: false,
    scopes: ['data.records:read'],
    operations: ['list_records'],
    riskTier: 'read_safe',
    honestNote: 'Connect with a scoped Airtable Personal Access Token.',
    docsUrl: 'https://airtable.com/developers/web/api/introduction',
  },
  {
    id: 'supabase',
    name: 'Supabase',
    category: 'Databases & Backend',
    authType: 'api_key',
    description: 'Read PostgREST tables and Edge Function health in Supabase projects.',
    envKeys: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
    oauthSupported: false,
    scopes: ['rest:read'],
    operations: ['query_table'],
    riskTier: 'approval_gated',
    honestNote: 'Service role keys remain strictly encrypted server-side.',
    docsUrl: 'https://supabase.com/docs',
  },
  {
    id: 'firebase',
    name: 'Firebase / Firestore',
    category: 'Databases & Backend',
    authType: 'api_key',
    description: 'Connect Cloud Firestore collections with security-rule enforcement.',
    envKeys: ['FIREBASE_PROJECT_ID'],
    oauthSupported: false,
    scopes: ['firestore'],
    operations: ['read_collection'],
    riskTier: 'mixed',
    honestNote: 'Project config is checked via firebase-applet-config.json when provisioned.',
    docsUrl: 'https://firebase.google.com/docs/firestore',
  },
  {
    id: 'postgresql',
    name: 'PostgreSQL / Cloud SQL',
    category: 'Databases & Backend',
    authType: 'connection_string',
    description: 'Execute parameterized read queries against a configured PostgreSQL database.',
    envKeys: ['DATABASE_URL'],
    oauthSupported: false,
    scopes: ['sql:select'],
    operations: ['inspect_schema', 'run_select_query'],
    riskTier: 'approval_gated',
    honestNote: 'Schema changes and writes are blocked unless explicitly approved.',
    docsUrl: 'https://www.postgresql.org/docs/',
  },
  // Cloud & Hosting + Monitoring
  {
    id: 'vercel',
    name: 'Vercel',
    category: 'Cloud & Edge Hosting',
    authType: 'api_key',
    description: 'Inspect Vercel projects, recent deployments, and domain health (`dopextention.vercel.app`).',
    envKeys: ['VERCEL_TOKEN'],
    oauthSupported: false,
    scopes: ['deployments:read', 'projects:read'],
    operations: ['list_deployments', 'list_projects'],
    riskTier: 'read_safe',
    honestNote: 'Ideal for checking live deployment status on Vercel.',
    docsUrl: 'https://vercel.com/docs/rest-api',
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    category: 'Cloud & Edge Hosting',
    authType: 'api_key',
    description: 'Inspect DNS records, Workers, and zone status.',
    envKeys: ['CLOUDFLARE_API_TOKEN'],
    oauthSupported: false,
    scopes: ['zone:read', 'workers:read'],
    operations: ['list_zones'],
    riskTier: 'read_safe',
    honestNote: 'Uses scoped Cloudflare API Tokens.',
    docsUrl: 'https://developers.cloudflare.com/api/',
  },
  {
    id: 'aws',
    name: 'Amazon Web Services (AWS)',
    category: 'Cloud & Edge Hosting',
    authType: 'api_key',
    description: 'Read CloudWatch alarms or S3 bucket metadata with least-privilege IAM keys.',
    envKeys: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'],
    oauthSupported: false,
    scopes: ['iam:readonly'],
    operations: ['list_buckets'],
    riskTier: 'approval_gated',
    honestNote: 'Always configure a read-only IAM role/user.',
    docsUrl: 'https://docs.aws.amazon.com/',
  },
  {
    id: 'azure',
    name: 'Microsoft Azure',
    category: 'Cloud & Edge Hosting',
    authType: 'oauth2',
    description: 'Monitor Azure subscriptions and App Service status.',
    envKeys: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['https://management.azure.com/.default'],
    operations: ['list_subscriptions'],
    riskTier: 'read_safe',
    honestNote: 'Configure Microsoft Entra service principal.',
    docsUrl: 'https://learn.microsoft.com/en-us/rest/api/azure/',
  },
  {
    id: 'gcp',
    name: 'Google Cloud Platform',
    category: 'Cloud & Edge Hosting',
    authType: 'oauth2',
    description: 'Inspect Cloud Run services and deployment metadata.',
    envKeys: ['GOOGLE_CLOUD_PROJECT'],
    oauthSupported: false,
    scopes: ['cloud-platform.read-only'],
    operations: ['list_services'],
    riskTier: 'read_safe',
    honestNote: 'Read-only metadata inspection.',
    docsUrl: 'https://cloud.google.com/apis',
  },
  {
    id: 'sentry',
    name: 'Sentry',
    category: 'Monitoring & Telemetry',
    authType: 'api_key',
    description: 'Review unresolved production exceptions and release health.',
    envKeys: ['SENTRY_AUTH_TOKEN'],
    oauthSupported: false,
    scopes: ['event:read', 'project:read'],
    operations: ['list_issues'],
    riskTier: 'read_safe',
    honestNote: 'Fetches top unresolved error groups.',
    docsUrl: 'https://docs.sentry.io/api/',
  },
  {
    id: 'datadog',
    name: 'Datadog',
    category: 'Monitoring & Telemetry',
    authType: 'api_key',
    description: 'Query active Datadog monitors and incident triggers.',
    envKeys: ['DD_API_KEY', 'DD_APP_KEY'],
    oauthSupported: false,
    scopes: ['monitors_read'],
    operations: ['list_monitors'],
    riskTier: 'read_safe',
    honestNote: 'Read-only monitor inspection.',
    docsUrl: 'https://docs.datadoghq.com/api/',
  },
  // Media & Social
  {
    id: 'spotify',
    name: 'Spotify',
    category: 'Media & Social',
    authType: 'oauth2',
    description: 'View current playback track, playlists, and saved library via Spotify OAuth 2.0.',
    envKeys: ['SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['user-read-playback-state', 'user-read-currently-playing'],
    operations: ['get_playback', 'list_playlists'],
    riskTier: 'read_safe',
    honestNote: 'Uses HTTP Basic client auth at Spotify Accounts token endpoint.',
    docsUrl: 'https://developer.spotify.com/dashboard',
  },
  {
    id: 'youtube',
    name: 'YouTube Data API',
    category: 'Media & Social',
    authType: 'oauth2',
    description: 'Inspect subscribed channels and curated playlists via Google OAuth.',
    envKeys: ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET'],
    oauthSupported: true,
    scopes: ['https://www.googleapis.com/auth/youtube.readonly'],
    operations: ['list_subscriptions'],
    riskTier: 'read_safe',
    honestNote: 'Uses official YouTube Data API v3 readonly scope.',
    docsUrl: 'https://developers.google.com/youtube/v3',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    category: 'Media & Social',
    authType: 'oauth2',
    description: 'Verify member profile identity via OpenID Connect.',
    envKeys: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'],
    oauthSupported: false,
    scopes: ['openid', 'profile', 'email'],
    operations: ['get_profile'],
    riskTier: 'read_safe',
    honestNote: 'Profile scopes only unless Share API approval is granted by LinkedIn.',
    docsUrl: 'https://learn.microsoft.com/en-us/linkedin/',
  },
  // Automation Platforms + Smart Home
  {
    id: 'n8n',
    name: 'n8n Workflows',
    category: 'Automation & Workflows',
    authType: 'api_key',
    description: 'Trigger approved n8n webhooks and list workflow statuses.',
    envKeys: ['N8N_API_KEY', 'N8N_BASE_URL'],
    oauthSupported: false,
    scopes: ['workflows:read', 'webhook:trigger'],
    operations: ['list_workflows', 'trigger_webhook'],
    riskTier: 'approval_gated',
    honestNote: 'Base URLs are SSRF-validated before outbound requests.',
    docsUrl: 'https://docs.n8n.io/api/',
  },
  {
    id: 'zapier_webhooks',
    name: 'Zapier Webhooks',
    category: 'Automation & Workflows',
    authType: 'api_key',
    description: 'Send signed event payloads to Zapier Catch Hook endpoints.',
    envKeys: ['ZAPIER_WEBHOOK_URL'],
    oauthSupported: false,
    scopes: ['webhook:trigger'],
    operations: ['trigger_webhook'],
    riskTier: 'approval_gated',
    honestNote: 'Always requires explicit user confirmation before firing external webhooks.',
    docsUrl: 'https://zapier.com/features/webhooks',
  },
  {
    id: 'make_integromat',
    name: 'Make Scenarios',
    category: 'Automation & Workflows',
    authType: 'api_key',
    description: 'Inspect Make scenarios and dispatch signed webhook events.',
    envKeys: ['MAKE_API_TOKEN'],
    oauthSupported: false,
    scopes: ['scenarios:read'],
    operations: ['list_scenarios'],
    riskTier: 'mixed',
    honestNote: 'Supports EU/US Make API hosts.',
    docsUrl: 'https://www.make.com/en/api-documentation',
  },
  {
    id: 'home_assistant',
    name: 'Home Assistant',
    category: 'Smart Home & IoT',
    authType: 'api_key',
    description: 'Sync real lights, switches, thermostats, and door locks with sensitive lock gating.',
    envKeys: ['HOME_ASSISTANT_URL', 'HOME_ASSISTANT_TOKEN'],
    oauthSupported: false,
    scopes: ['states:read', 'services:call'],
    operations: ['sync_entities', 'control_entity'],
    riskTier: 'mixed',
    honestNote: 'Lock/unlock actions always require confirmation.',
    docsUrl: 'https://developers.home-assistant.io/docs/api/rest/',
  },
  // Open Standards & APIs
  {
    id: 'mcp_client',
    name: 'MCP Servers (Model Context Protocol)',
    category: 'Open Standards & APIs',
    authType: 'mcp',
    description: 'Register Streamable HTTP MCP servers, discover tools/resources/prompts, and gate tool calls.',
    envKeys: [],
    oauthSupported: false,
    scopes: ['tools/list', 'tools/call', 'resources/list', 'prompts/list'],
    operations: ['initialize', 'list_tools', 'call_tool'],
    riskTier: 'approval_gated',
    honestNote: 'Enforces SSRF validation and user approval for mutating MCP tools.',
    docsUrl: 'https://modelcontextprotocol.io/',
  },
  {
    id: 'openapi_connector',
    name: 'OpenAPI 3.x Custom Connector',
    category: 'Open Standards & APIs',
    authType: 'openapi',
    description: 'Import OpenAPI 3.x JSON schemas to inspect endpoints and send SSRF-safe HTTP requests.',
    envKeys: [],
    oauthSupported: false,
    scopes: ['http:read', 'http:write'],
    operations: ['import_spec', 'execute_operation'],
    riskTier: 'approval_gated',
    honestNote: 'Blocks localhost/private IPs and gates POST/PUT/PATCH/DELETE calls behind confirmation.',
    docsUrl: 'https://spec.openapis.org/oas/latest.html',
  },
];

export const INTEGRATION_CATEGORIES: Array<'All' | IntegrationCategory> = [
  'All',
  'Email & Calendar',
  'Cloud Storage & Docs',
  'Team Chat & Messaging',
  'Code & Version Control',
  'Issue Tracking & Agile',
  'CRM & Revenue',
  'E-Commerce',
  'Databases & Backend',
  'Cloud & Edge Hosting',
  'Monitoring & Telemetry',
  'Automation & Workflows',
  'Video & Voice Calls',
  'Media & Social',
  'Smart Home & IoT',
  'Open Standards & APIs',
];

function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true; // Cloud metadata & link-local
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

export function validateExternalUrlForSsrf(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
} {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid URL syntax.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, reason: 'Blocked URL scheme: only http:// and https:// URLs are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'Blocked embedded credentials inside URL.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostname === 'localhost' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname === '::' ||
    hostname.startsWith('fe80:') ||
    hostname.startsWith('fc') ||
    hostname.startsWith('fd') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal' ||
    isPrivateIpv4(hostname)
  ) {
    return {
      valid: false,
      reason: `Blocked internal/loopback/metadata host "${hostname}" under SSRF protection policy.`,
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

export interface OpenApiOperationSummary {
  id: string;
  method: string;
  path: string;
  summary: string;
  requiresApproval: boolean;
}

export interface ParsedOpenApiSummary {
  valid: boolean;
  title?: string;
  version?: string;
  serverUrl?: string;
  operations: OpenApiOperationSummary[];
  errors: string[];
}

export function parseOpenApiSpecSummary(specInput: unknown): ParsedOpenApiSummary {
  if (!specInput || typeof specInput !== 'object') {
    return { valid: false, operations: [], errors: ['OpenAPI document must be a valid JSON object.'] };
  }
  const obj = specInput as Record<string, unknown>;
  const openapiVersion = typeof obj.openapi === 'string' ? obj.openapi : '';
  if (!openapiVersion.startsWith('3.')) {
    return { valid: false, operations: [], errors: ['Only OpenAPI 3.x documents are supported (missing openapi: "3.x").'] };
  }

  const info = (obj.info && typeof obj.info === 'object' ? obj.info : {}) as Record<string, unknown>;
  const title = typeof info.title === 'string' && info.title.trim() ? info.title.trim().slice(0, 80) : 'Custom OpenAPI';
  const version = typeof info.version === 'string' ? info.version : '1.0.0';

  const servers = Array.isArray(obj.servers) ? obj.servers : [];
  const rawServerUrl =
    servers[0] && typeof servers[0] === 'object' && typeof (servers[0] as Record<string, unknown>).url === 'string'
      ? ((servers[0] as Record<string, unknown>).url as string)
      : '';

  if (!rawServerUrl) {
    return { valid: false, operations: [], errors: ['OpenAPI spec must define at least one https:// server URL in servers[0].url.'] };
  }

  const ssrfCheck = validateExternalUrlForSsrf(rawServerUrl);
  if (!ssrfCheck.valid) {
    return { valid: false, operations: [], errors: [ssrfCheck.reason || 'Unsafe server URL.'] };
  }

  const pathsObj = obj.paths && typeof obj.paths === 'object' ? (obj.paths as Record<string, unknown>) : {};
  const operations: OpenApiOperationSummary[] = [];
  const allowedMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);

  for (const [routePath, methodsMap] of Object.entries(pathsObj)) {
    if (!methodsMap || typeof methodsMap !== 'object') continue;
    for (const [m, opRaw] of Object.entries(methodsMap as Record<string, unknown>)) {
      const lower = m.toLowerCase();
      if (!allowedMethods.has(lower)) continue;
      const op = (opRaw && typeof opRaw === 'object' ? opRaw : {}) as Record<string, unknown>;
      const upper = lower.toUpperCase();
      operations.push({
        id:
          typeof op.operationId === 'string' && op.operationId.trim()
            ? op.operationId.trim()
            : `${lower}_${routePath.replace(/[^a-zA-Z0-9]+/g, '_')}`,
        method: upper,
        path: routePath,
        summary: typeof op.summary === 'string' ? op.summary : `${upper} ${routePath}`,
        requiresApproval: upper !== 'GET',
      });
    }
  }

  if (operations.length === 0) {
    return { valid: false, operations: [], errors: ['OpenAPI document defines zero HTTP operations under paths.'] };
  }

  return {
    valid: true,
    title,
    version,
    serverUrl: ssrfCheck.normalizedUrl!.replace(/\/+$/, ''),
    operations: operations.slice(0, 60),
    errors: [],
  };
}

export function validateMcpServerRegistration(input: {
  name?: string;
  endpointUrl?: string;
}): { valid: boolean; name?: string; endpointUrl?: string; reason?: string } {
  const name = input.name?.trim().slice(0, 64) ?? '';
  if (!name) {
    return { valid: false, reason: 'MCP server name is required.' };
  }
  const urlCheck = validateExternalUrlForSsrf(input.endpointUrl ?? '');
  if (!urlCheck.valid || !urlCheck.normalizedUrl) {
    return { valid: false, reason: urlCheck.reason || 'Valid external MCP URL is required.' };
  }
  return {
    valid: true,
    name,
    endpointUrl: urlCheck.normalizedUrl,
  };
}

export function normalizeProviderEmail(
  provider: string,
  raw: { id: string; subject?: string; from?: string; receivedAt?: string; snippet?: string; unread?: boolean }
): NormalizedEmailRecord {
  return {
    provider,
    id: raw.id,
    subject: raw.subject?.trim() || '(No Subject)',
    from: raw.from?.trim() || 'Unknown sender',
    receivedAt: raw.receivedAt || new Date().toISOString(),
    snippet: raw.snippet ?? '',
    unread: Boolean(raw.unread),
  };
}

export function normalizeProviderEvent(
  provider: string,
  raw: { id: string; title?: string; startsAt?: string; endsAt?: string; location?: string }
): NormalizedCalendarEvent {
  return {
    provider,
    id: raw.id,
    title: raw.title?.trim() || 'Untitled Event',
    startsAt: raw.startsAt || new Date().toISOString(),
    endsAt: raw.endsAt || new Date().toISOString(),
    location: raw.location,
  };
}

export function normalizeProviderFile(
  provider: string,
  raw: { id: string; name?: string; mimeType?: string; updatedAt?: string; webUrl?: string }
): NormalizedFileRecord {
  return {
    provider,
    id: raw.id,
    name: raw.name?.trim() || 'Untitled File',
    mimeType: raw.mimeType || 'application/octet-stream',
    updatedAt: raw.updatedAt || new Date().toISOString(),
    webUrl: raw.webUrl,
  };
}
