import { AppLanguage, TabId, UserRole } from '../types';

export const NAV_LABELS: Record<AppLanguage, Record<TabId, { label: string; short: string }>> = {
  pt: {
    dashboard: { label: 'Painel Geral', short: 'Painel' },
    viabilidade: { label: 'Viabilidade', short: 'Viabil.' },
    resumo: { label: 'Resumo', short: 'Resumo' },
    cronograma: { label: 'Cronograma & Etapas', short: 'Etapas' },
    diario: { label: 'Diário de Obra', short: 'Diário' },
    colaboradores: { label: 'Funcionários & Prestadores', short: 'Equipe' },
    fotos: { label: 'Relatórios Fotográficos', short: 'Fotos' },
    assinaturas: { label: 'Assinatura Digital', short: 'Assinar' },
    financeiro: { label: 'Financeiro', short: 'Financeiro' },
    compras: { label: 'Compras', short: 'Compras' },
    fornecedores: { label: 'Fornecedores', short: 'Fornec.' },
    orcamentos: { label: 'Orçamentos / Propostas', short: 'Propostas' },
    requisicoes: { label: 'Requisições', short: 'Requis.' },
    estoque: { label: 'Estoque', short: 'Estoque' },
    perdas: { label: 'Perdas & Retrabalhos', short: 'Perdas' },
    permissoes: { label: 'Portais & Permissões', short: 'Portais' },
    classificados: { label: 'Classificados', short: 'Classif.' },
    visitante_portal: { label: 'Propostas & Portfólio', short: 'Enviar' },
    planos: { label: 'Planos & Assinatura', short: 'Planos' },
    configuracoes: { label: 'Configurações', short: 'Config.' },
  },
  en: {
    dashboard: { label: 'Overview Dashboard', short: 'Overview' },
    viabilidade: { label: 'Viability', short: 'Viability' },
    resumo: { label: 'Summary', short: 'Summary' },
    cronograma: { label: 'Schedule & Stages', short: 'Stages' },
    diario: { label: 'Daily Site Log', short: 'Daily Log' },
    colaboradores: { label: 'Staff & Contractors', short: 'Team' },
    fotos: { label: 'Photo Reports', short: 'Photos' },
    assinaturas: { label: 'Digital Signatures', short: 'Sign' },
    financeiro: { label: 'Finance', short: 'Finance' },
    compras: { label: 'Purchases', short: 'Purchases' },
    fornecedores: { label: 'Suppliers', short: 'Suppliers' },
    orcamentos: { label: 'Quotes / Proposals', short: 'Proposals' },
    requisicoes: { label: 'Requisitions', short: 'Reqs.' },
    estoque: { label: 'Inventory', short: 'Inventory' },
    perdas: { label: 'Waste & Rework', short: 'Waste' },
    permissoes: { label: 'Portals & Permissions', short: 'Portals' },
    classificados: { label: 'Classifieds', short: 'Classif.' },
    visitante_portal: { label: 'Proposals & Portfolio', short: 'Submit' },
    planos: { label: 'Plans & Billing', short: 'Plans' },
    configuracoes: { label: 'Settings', short: 'Settings' },
  },
  es: {
    dashboard: { label: 'Panel General', short: 'Panel' },
    viabilidade: { label: 'Viabilidad', short: 'Viabil.' },
    resumo: { label: 'Resumen', short: 'Resumen' },
    cronograma: { label: 'Cronograma & Etapas', short: 'Etapas' },
    diario: { label: 'Diario de Obra', short: 'Diario' },
    colaboradores: { label: 'Personal & Contratistas', short: 'Equipo' },
    fotos: { label: 'Informes Fotográficos', short: 'Fotos' },
    assinaturas: { label: 'Firma Digital', short: 'Firmar' },
    financeiro: { label: 'Finanzas', short: 'Finanzas' },
    compras: { label: 'Compras', short: 'Compras' },
    fornecedores: { label: 'Proveedores', short: 'Proveed.' },
    orcamentos: { label: 'Presupuestos / Propuestas', short: 'Propuestas' },
    requisicoes: { label: 'Requisiciones', short: 'Requis.' },
    estoque: { label: 'Inventario', short: 'Inventario' },
    perdas: { label: 'Pérdidas & Retrabajos', short: 'Pérdidas' },
    permissoes: { label: 'Portales & Permisos', short: 'Portales' },
    classificados: { label: 'Clasificados', short: 'Clasif.' },
    visitante_portal: { label: 'Propuestas & Portafolio', short: 'Enviar' },
    planos: { label: 'Planes y Suscripción', short: 'Planes' },
    configuracoes: { label: 'Configuración', short: 'Config.' },
  },
};

export const ROLE_LABELS_I18N: Record<AppLanguage, Record<UserRole, string>> = {
  pt: { gestor: 'Gestor', construtor: 'Construtor', cliente: 'Cliente', visitante: 'Visitante' },
  en: { gestor: 'Manager', construtor: 'Builder', cliente: 'Client', visitante: 'Visitor' },
  es: { gestor: 'Gestor', construtor: 'Constructor', cliente: 'Cliente', visitante: 'Visitante' },
};

export const UI_COPY: Record<
  AppLanguage,
  {
    selectedProject: string;
    newProject: string;
    switchPortal: string;
    mobileView: string;
    webView: string;
    criticalNotifications: string;
    markRead: string;
    noCriticalAlerts: string;
    settingsTitle: string;
    settingsSubtitle: string;
    resetDefaults: string;
    userProfileTitle: string;
    userProfileSubtitle: string;
    userName: string;
    userEmail: string;
    userPhone: string;
    userRoleTitle: string;
    userDoc: string;
    userCompany: string;
    userPhoto: string;
    changePhoto: string;
    saveUserBtn: string;
    savedFeedback: string;
    projectSummaryTitle: string;
    projectSummarySubtitle: string;
    projectName: string;
    projectAddress: string;
    projectTechLead: string;
    projectClient: string;
    projectArea: string;
    projectBudget: string;
    projectLaborCost: string;
    projectLaborPct: string;
    projectMaterialCost: string;
    projectMaterialPct: string;
    projectOtherCosts: string;
    projectStart: string;
    projectEnd: string;
    saveProjectSummary: string;
    openFullProjectEdit: string;
    stagesCount: string;
    purchasesCount: string;
    diariesCount: string;
    photosCount: string;
    stockCount: string;
    languageTitle: string;
    languageSubtitle: string;
    themeTitle: string;
    themeSubtitle: string;
    themeLight: string;
    themeLightDesc: string;
    themeDark: string;
    themeDarkDesc: string;
    colorTitle: string;
    colorSubtitle: string;
    fontTitle: string;
    fontSubtitle: string;
    layoutTitle: string;
    layoutSubtitle: string;
    projectLifecycleTitle: string;
    projectLifecycleSubtitle: string;
    archiveProjectBtn: string;
    unarchiveProjectBtn: string;
    archivedBadge: string;
    deleteProjectBtn: string;
    deleteConfirmTitle: string;
    deleteConfirmDesc: string;
    deleteConfirmBtn: string;
    cancelBtn: string;
    archivedListTitle: string;
    openProjectBtn: string;
    logoutBtn: string;
    loginTitle: string;
    loginSubtitle: string;
    loginUserLabel: string;
    loginPassLabel: string;
    loginSubmitBtn: string;
    visitorAccessTitle: string;
    visitorAccessSubtitle: string;
  }
> = {
  pt: {
    selectedProject: 'Obra Selecionada',
    newProject: 'Nova Obra',
    switchPortal: 'Alternar Portal de Acesso',
    mobileView: 'App Mobile',
    webView: 'Modo Web',
    criticalNotifications: 'Notificações Críticas',
    markRead: 'Marcar lidas',
    noCriticalAlerts: 'Nenhum alerta crítico no projeto atual.',
    settingsTitle: 'Configurações Gerais & Personalização',
    settingsSubtitle:
      'Edite seus dados de usuário, confira e ajuste o resumo da obra e personalize idioma, tema, cores, fontes e layout',
    resetDefaults: 'Restaurar Padrões Visuais',
    userProfileTitle: 'Dados do Usuário',
    userProfileSubtitle: 'Informações editáveis vinculadas ao portal ativo',
    userName: 'Nome Completo',
    userEmail: 'E-mail',
    userPhone: 'Telefone / WhatsApp',
    userRoleTitle: 'Cargo / Função',
    userDoc: 'CREA / CAU / CPF',
    userCompany: 'Empresa / Escritório',
    userPhoto: 'Foto de Perfil',
    changePhoto: 'Enviar Foto',
    saveUserBtn: 'Salvar Dados do Usuário',
    savedFeedback: 'Alterações salvas com sucesso',
    projectSummaryTitle: 'Parâmetros da Obra (Resumido)',
    projectSummarySubtitle: 'Visão rápida e edição direta dos dados principais da obra ativa',
    projectName: 'Nome da Obra',
    projectAddress: 'Endereço',
    projectTechLead: 'Responsável Técnico',
    projectClient: 'Cliente / Proprietário',
    projectArea: 'Área Prevista (m²)',
    projectBudget: 'Valor Total Previsto (R$)',
    projectLaborCost: 'Custo Total Mão de Obra (R$)',
    projectLaborPct: '% Mão de Obra',
    projectMaterialCost: 'Custo Total Materiais (R$)',
    projectMaterialPct: '% Materiais',
    projectOtherCosts: 'Outros Custos (Inclusos no Total)',
    projectStart: 'Data de Início',
    projectEnd: 'Previsão de Entrega',
    saveProjectSummary: 'Atualizar Parâmetros',
    openFullProjectEdit: 'Edição Completa',
    stagesCount: 'Etapas',
    purchasesCount: 'Compras',
    diariesCount: 'Diários',
    photosCount: 'Fotos',
    stockCount: 'Itens Estoque',
    languageTitle: 'Idioma da Plataforma',
    languageSubtitle: 'Escolha o idioma de exibição do sistema',
    themeTitle: 'Template Claro ou Escuro',
    themeSubtitle: 'Alterne entre a interface clara de alta legibilidade e o modo escuro',
    themeLight: 'Template Claro',
    themeLightDesc: 'Superfícies claras e contraste nítido para escritório e campo',
    themeDark: 'Template Escuro',
    themeDarkDesc: 'Fundo escuro confortável para uso noturno e salas técnicas',
    colorTitle: 'Paleta de Cor Principal (5 Opções)',
    colorSubtitle: 'Aplica a cor de destaque em botões, menus ativos e indicadores',
    fontTitle: 'Fonte de Letras (5 Opções)',
    fontSubtitle: 'Escolha a família tipográfica de todo o aplicativo',
    layoutTitle: 'Enquadramento & Layout (PC, Tablet e Celular)',
    layoutSubtitle: 'Detecção automática por dispositivo ou escolha manual da barra de navegação',
    projectLifecycleTitle: 'Arquivar ou Excluir Obra',
    projectLifecycleSubtitle:
      'Arquive obras concluídas para mantê-las no histórico ou exclua permanentemente uma obra cadastrada',
    archiveProjectBtn: 'Arquivar Obra',
    unarchiveProjectBtn: 'Desarquivar Obra',
    archivedBadge: 'Obra Arquivada',
    deleteProjectBtn: 'Excluir Obra',
    deleteConfirmTitle: 'Confirmar exclusão permanente?',
    deleteConfirmDesc:
      'Todos os dados, etapas, financeiro, compras, diários e fotos desta obra serão removidos permanentemente.',
    deleteConfirmBtn: 'Sim, Excluir Obra',
    cancelBtn: 'Cancelar',
    archivedListTitle: 'Obras Arquivadas',
    openProjectBtn: 'Abrir',
    logoutBtn: 'Sair',
    loginTitle: 'Entrar no MaisObra',
    loginSubtitle: 'Acesse seu portal de gestão, campo, cliente ou visitante',
    loginUserLabel: 'Usuário ou E-mail',
    loginPassLabel: 'Senha de Acesso',
    loginSubmitBtn: 'Acessar Plataforma',
    visitorAccessTitle: 'Login do Usuário Visitante (Configurável pelo Gestor)',
    visitorAccessSubtitle:
      'Defina login, senha, status ativo e validade para visitantes acompanharem a obra com segurança',
  },
  en: {
    selectedProject: 'Selected Project',
    newProject: 'New Project',
    switchPortal: 'Switch Access Portal',
    mobileView: 'Mobile App',
    webView: 'Web Mode',
    criticalNotifications: 'Critical Notifications',
    markRead: 'Mark as read',
    noCriticalAlerts: 'No critical alerts on the current project.',
    settingsTitle: 'General Settings & Customization',
    settingsSubtitle:
      'Edit your user profile, review summarized project parameters, and customize language, theme, colors, fonts, and layout',
    resetDefaults: 'Reset Visual Defaults',
    userProfileTitle: 'User Details',
    userProfileSubtitle: 'Editable profile linked to the active portal',
    userName: 'Full Name',
    userEmail: 'Email',
    userPhone: 'Phone / WhatsApp',
    userRoleTitle: 'Job Title / Role',
    userDoc: 'License / Tax ID',
    userCompany: 'Company / Studio',
    userPhoto: 'Profile Photo',
    changePhoto: 'Upload Photo',
    saveUserBtn: 'Save User Details',
    savedFeedback: 'Changes saved successfully',
    projectSummaryTitle: 'Project Parameters (Summary)',
    projectSummarySubtitle: 'Quick overview and direct editing of the active project details',
    projectName: 'Project Name',
    projectAddress: 'Address',
    projectTechLead: 'Technical Lead',
    projectClient: 'Client / Owner',
    projectArea: 'Planned Area (m²)',
    projectBudget: 'Planned Total Value ($)',
    projectLaborCost: 'Total Labor Cost ($)',
    projectLaborPct: 'Labor %',
    projectMaterialCost: 'Total Materials Cost ($)',
    projectMaterialPct: 'Materials %',
    projectOtherCosts: 'Other Costs (Included in Total)',
    projectStart: 'Start Date',
    projectEnd: 'Target Completion',
    saveProjectSummary: 'Update Parameters',
    openFullProjectEdit: 'Full Edit',
    stagesCount: 'Stages',
    purchasesCount: 'Purchases',
    diariesCount: 'Site Logs',
    photosCount: 'Photos',
    stockCount: 'Stock Items',
    languageTitle: 'Platform Language',
    languageSubtitle: 'Select the interface display language',
    themeTitle: 'Light or Dark Template',
    themeSubtitle: 'Switch between crisp daylight surfaces and dark mode',
    themeLight: 'Light Template',
    themeLightDesc: 'Clean light surfaces with sharp contrast for office and site',
    themeDark: 'Dark Template',
    themeDarkDesc: 'Low-glare dark surfaces for evening work and control rooms',
    colorTitle: 'Primary Color Palette (5 Options)',
    colorSubtitle: 'Applies the accent color to buttons, active navigation, and highlights',
    fontTitle: 'Typography / Fonts (5 Options)',
    fontSubtitle: 'Select the font family used across the entire platform',
    layoutTitle: 'Device Framing & Layout (PC, Tablet & Mobile)',
    layoutSubtitle: 'Automatic device adaptation or manual navigation bar layout',
    projectLifecycleTitle: 'Archive or Delete Project',
    projectLifecycleSubtitle:
      'Archive completed projects for safekeeping or permanently delete a project',
    archiveProjectBtn: 'Archive Project',
    unarchiveProjectBtn: 'Unarchive Project',
    archivedBadge: 'Archived Project',
    deleteProjectBtn: 'Delete Project',
    deleteConfirmTitle: 'Confirm permanent deletion?',
    deleteConfirmDesc:
      'All stages, finances, purchases, daily logs, and photos for this project will be permanently removed.',
    deleteConfirmBtn: 'Yes, Delete Project',
    cancelBtn: 'Cancel',
    archivedListTitle: 'Archived Projects',
    openProjectBtn: 'Open',
    logoutBtn: 'Sign out',
    loginTitle: 'Sign in to MaisObra',
    loginSubtitle: 'Access your manager, builder, client, or visitor portal',
    loginUserLabel: 'Username or Email',
    loginPassLabel: 'Password',
    loginSubmitBtn: 'Sign In',
    visitorAccessTitle: 'Visitor User Login (Manager Configurable)',
    visitorAccessSubtitle:
      'Set login, password, active status, and expiration date for guest visitors',
  },
  es: {
    selectedProject: 'Obra Seleccionada',
    newProject: 'Nueva Obra',
    switchPortal: 'Cambiar Portal de Acceso',
    mobileView: 'App Móvil',
    webView: 'Modo Web',
    criticalNotifications: 'Notificaciones Críticas',
    markRead: 'Marcar leídas',
    noCriticalAlerts: 'Sin alertas críticas en el proyecto actual.',
    settingsTitle: 'Configuración General & Personalización',
    settingsSubtitle:
      'Edite sus datos de usuario, revise los parámetros resumidos de la obra y personalice idioma, tema, colores, fuentes y diseño',
    resetDefaults: 'Restaurar Valores Visuales',
    userProfileTitle: 'Datos del Usuario',
    userProfileSubtitle: 'Información editable vinculada al portal activo',
    userName: 'Nombre Completo',
    userEmail: 'Correo Electrónico',
    userPhone: 'Teléfono / WhatsApp',
    userRoleTitle: 'Cargo / Función',
    userDoc: 'Registro Profesional / DNI',
    userCompany: 'Empresa / Estudio',
    userPhoto: 'Foto de Perfil',
    changePhoto: 'Subir Foto',
    saveUserBtn: 'Guardar Datos del Usuario',
    savedFeedback: 'Cambios guardados correctamente',
    projectSummaryTitle: 'Parámetros de la Obra (Resumido)',
    projectSummarySubtitle: 'Vista rápida y edición directa de los datos principales de la obra activa',
    projectName: 'Nombre de la Obra',
    projectAddress: 'Dirección',
    projectTechLead: 'Responsable Técnico',
    projectClient: 'Cliente / Propietario',
    projectArea: 'Superficie Prevista (m²)',
    projectBudget: 'Valor Total Previsto',
    projectLaborCost: 'Costo Total Mano de Obra',
    projectLaborPct: '% Mano de Obra',
    projectMaterialCost: 'Costo Total Materiales',
    projectMaterialPct: '% Materiales',
    projectOtherCosts: 'Otros Costos (Incluidos en Total)',
    projectStart: 'Fecha de Inicio',
    projectEnd: 'Entrega Prevista',
    saveProjectSummary: 'Actualizar Parámetros',
    openFullProjectEdit: 'Edición Completa',
    stagesCount: 'Etapas',
    purchasesCount: 'Compras',
    diariesCount: 'Diarios',
    photosCount: 'Fotos',
    stockCount: 'Ítems Stock',
    languageTitle: 'Idioma de la Plataforma',
    languageSubtitle: 'Elija el idioma de visualización del sistema',
    themeTitle: 'Plantilla Clara u Oscura',
    themeSubtitle: 'Alterne entre interfaz clara de alta legibilidad y modo oscuro',
    themeLight: 'Plantilla Clara',
    themeLightDesc: 'Superficies claras y contraste nítido para oficina y obra',
    themeDark: 'Plantilla Oscura',
    themeDarkDesc: 'Fondo oscuro cómodo para uso nocturno y salas técnicas',
    colorTitle: 'Paleta de Color Principal (5 Opciones)',
    colorSubtitle: 'Aplica el color de acento en botones, menús activos e indicadores',
    fontTitle: 'Fuente de Letras (5 Opciones)',
    fontSubtitle: 'Elija la familia tipográfica de toda la aplicación',
    layoutTitle: 'Diseño y Ajuste por Dispositivo (PC, Tablet y Celular)',
    layoutSubtitle: 'Detección automática del dispositivo o selección manual de navegación',
    projectLifecycleTitle: 'Archivar o Eliminar Obra',
    projectLifecycleSubtitle:
      'Archive obras finalizadas para conservar su historial o elimine permanentemente una obra registrada',
    archiveProjectBtn: 'Archivar Obra',
    unarchiveProjectBtn: 'Desarchivar Obra',
    archivedBadge: 'Obra Archivada',
    deleteProjectBtn: 'Eliminar Obra',
    deleteConfirmTitle: '¿Confirmar eliminación permanente?',
    deleteConfirmDesc:
      'Todos los datos, etapas, finanzas, compras, diarios y fotos de esta obra se eliminarán permanentemente.',
    deleteConfirmBtn: 'Sí, Eliminar Obra',
    cancelBtn: 'Cancelar',
    archivedListTitle: 'Obras Archivadas',
    openProjectBtn: 'Abrir',
    logoutBtn: 'Salir',
    loginTitle: 'Ingresar a MaisObra',
    loginSubtitle: 'Acceda a su portal de gestor, constructor, cliente o visitante',
    loginUserLabel: 'Usuario o Correo',
    loginPassLabel: 'Contraseña',
    loginSubmitBtn: 'Ingresar a la Plataforma',
    visitorAccessTitle: 'Acceso de Usuario Visitante (Configurable por el Gestor)',
    visitorAccessSubtitle:
      'Defina usuario, contraseña, estado activo y vigencia para visitantes de la obra',
  },
};
