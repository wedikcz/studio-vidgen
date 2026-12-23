'use client';

import { useLanguage } from './storageHooks';

export interface TranslationBundle {
  nav: {
    director: string;
    studio: string;
    video: string;
    gallery: string;
    registry: string;
    superpowers: string;
    languageLabel: string;
  };
  auth: {
    signIn: string;
    signUp: string;
    signOut: string;
    myCreations: string;
    history: string;
    moderation: string;
  };
  hero: {
    latestModel: string;
    generateFree: string;
    browseGallery: string;
    subtitle: string;
    capAgeGated: string;
    capAgeGatedDesc: string;
    capNoSignup: string;
    capNoSignupDesc: string;
    capFormats: string;
    capFormatsDesc: string;
    capCheckpoints: string;
    capCheckpointsDesc: string;
  };
  toolbar: {
    image: string;
    video: string;
    flick: string;
    searchPlaceholder: string;
    sortLikes: string;
    sortRecent: string;
    sortPopular: string;
    showing: string;
    creations: string;
  };
  director: {
    projects: string;
    projectLibrary: string;
    newProject: string;
    duplicate: string;
    delete: string;
    confirm: string;
    save: string;
    saved: string;
    autoSaved: string;
    scenes: string;
    total: string;
    rendered: string;
    renderTimeline: string;
    renderingTimeline: string;
    send: string;
    askPlaceholder: string;
  };
  footer: {
    affiliate: string;
    tos: string;
    privacy: string;
    close: string;
    localPersistence: string;
    complianceEnforced: string;
  };
  hub: {
    title: string;
    subtitle: string;
    zeroApiKeys: string;
    tabModels: string;
    tabJwt: string;
    tabMcp: string;
    tabBackends: string;
    tabHosting: string;
    openFullRegistry: string;
  };
  registry: {
    title: string;
    subtitle: string;
    signInLive: string;
    refresh: string;
    tabTools: string;
    tabVideoEngines: string;
    tabModels: string;
    tabProviders: string;
    tabWorkflows: string;
    tabVideoLab: string;
    runSmokeTest: string;
    runTest: string;
    generateVideo: string;
    enhancePrompt: string;
    downloadVideo: string;
    saveToGallery: string;
    tryHfSpace: string;
    includeAudio: string;
  };
}

const EN: TranslationBundle = {
  nav: {
    director: 'AI Director',
    studio: 'Studio',
    video: 'Video',
    gallery: 'Gallery',
    registry: 'Registry',
    superpowers: 'AI Superpowers',
    languageLabel: 'Language',
  },
  auth: {
    signIn: 'Sign In',
    signUp: 'Sign Up',
    signOut: 'Sign Out',
    myCreations: 'My Creations & Generations',
    history: 'Generation History Log',
    moderation: 'Moderation & Admin Queue',
  },
  hero: {
    latestModel: 'Latest Model:',
    generateFree: 'Generate for free',
    browseGallery: 'Browse gallery',
    subtitle:
      'Our free artificial intelligence tool generates images and videos of adults over 18 from your text description within seconds. No signup required.',
    capAgeGated: '18+ Only Content',
    capAgeGatedDesc: 'Age-gated & secure',
    capNoSignup: 'No Signup Needed',
    capNoSignupDesc: 'Instant generation',
    capFormats: 'Image + Video + Flick',
    capFormatsDesc: 'Full media formats',
    capCheckpoints: 'Checkpoints & LoRA',
    capCheckpointsDesc: 'SDXL & Illustrious',
  },
  toolbar: {
    image: 'Image',
    video: 'Video',
    flick: 'Flick',
    searchPlaceholder: 'Search prompts… e.g. portrait, glamour, anime',
    sortLikes: 'Most liked',
    sortRecent: 'Recent',
    sortPopular: 'Popular',
    showing: 'Showing',
    creations: 'creations',
  },
  director: {
    projects: 'Projects',
    projectLibrary: 'Project Library',
    newProject: 'New',
    duplicate: 'Duplicate project',
    delete: 'Delete project',
    confirm: 'Confirm',
    save: 'Save',
    saved: 'Saved',
    autoSaved: 'Auto-saved',
    scenes: 'scenes',
    total: 'total',
    rendered: 'rendered',
    renderTimeline: 'Render Timeline',
    renderingTimeline: 'Rendering Timeline…',
    send: 'Send',
    askPlaceholder: 'Describe a scene, revision, camera move, or full storyboard…',
  },
  footer: {
    affiliate: 'Affiliate Program',
    tos: 'Terms of Service',
    privacy: 'Privacy Policy',
    close: 'Close',
    localPersistence: 'Local Workspace Persistence',
    complianceEnforced: '18+ Compliance Enforced',
  },
  hub: {
    title: 'Open-Weight Studio Hub',
    subtitle: 'Manage open-weight models, unified JWT sessions, MCP tools, self-hosted backends, and free hosting.',
    zeroApiKeys: 'Zero API Keys',
    tabModels: 'Models & HF',
    tabJwt: 'JWT & Auth',
    tabMcp: 'MCP & BiFrost',
    tabBackends: 'Backends',
    tabHosting: 'Free Hosting',
    openFullRegistry: 'Open Full Registry Dashboard',
  },
  registry: {
    title: 'MCP Tool & AI Video Registry',
    subtitle: 'Inspect registered OSINT tools, open-weight video engines, providers, and free workflows served by /api/v10/mcp.',
    signInLive: 'Sign In for Live Calls',
    refresh: 'Refresh',
    tabTools: 'MCP Tools',
    tabVideoEngines: 'Video Engines',
    tabModels: 'Models',
    tabProviders: 'Providers',
    tabWorkflows: 'Workflows',
    tabVideoLab: 'Free Video Lab',
    runSmokeTest: 'Run Smoke Test',
    runTest: 'Run Test',
    generateVideo: 'Generate Free AI Video',
    enhancePrompt: 'Enhance prompt (free)',
    downloadVideo: 'Download Video',
    saveToGallery: 'Save to Gallery',
    tryHfSpace: 'Try HF Gradio Space for real clip first',
    includeAudio: 'Include ambient cinema audio track',
  },
};

type PartialBundle = {
  [K in keyof TranslationBundle]?: Partial<TranslationBundle[K]>;
};

const TRANSLATIONS: Record<string, PartialBundle> = {
  en: EN,
  cs: {
    nav: {
      director: 'AI Režisér',
      studio: 'Studio',
      video: 'Video',
      gallery: 'Galerie',
      registry: 'Registr',
      superpowers: 'AI Nástroje',
      languageLabel: 'Jazyk',
    },
    auth: {
      signIn: 'Přihlásit se',
      signUp: 'Registrace',
      signOut: 'Odhlásit se',
      myCreations: 'Moje tvorba',
      history: 'Historie generování',
      moderation: 'Moderace a fronta',
    },
    hero: {
      latestModel: 'Nejnovější model:',
      generateFree: 'Generovat zdarma',
      browseGallery: 'Procházet galerii',
      subtitle:
        'Nástroj AI generuje obrázky a videa z textového popisu během několika sekund. Bez nutnosti registrace.',
      capAgeGated: 'Pouze 18+',
      capAgeGatedDesc: 'Ověření věku',
      capNoSignup: 'Bez registrace',
      capNoSignupDesc: 'Okamžité generování',
      capFormats: 'Obrázek + Video + Flick',
      capFormatsDesc: 'Všechny formáty',
      capCheckpoints: 'Modely a LoRA',
      capCheckpointsDesc: 'SDXL a Illustrious',
    },
    toolbar: {
      image: 'Obrázky',
      video: 'Video',
      flick: 'Flick',
      searchPlaceholder: 'Hledat prompty…',
      sortLikes: 'Nejlépe hodnocené',
      sortRecent: 'Nejnovější',
      sortPopular: 'Populární',
      showing: 'Zobrazeno',
      creations: 'výtvorů',
    },
    director: {
      projects: 'Projekty',
      projectLibrary: 'Knihovna projektů',
      newProject: 'Nový',
      duplicate: 'Duplikovat projekt',
      delete: 'Smazat projekt',
      confirm: 'Potvrdit',
      save: 'Uložit',
      saved: 'Uloženo',
      autoSaved: 'Automaticky uloženo',
      scenes: 'scén',
      total: 'celkem',
      rendered: 'vyrenderováno',
      renderTimeline: 'Renderovat osu',
      renderingTimeline: 'Renderování…',
      send: 'Odeslat',
      askPlaceholder: 'Popište scénu, změny, pohyb kamery nebo celý storyboard…',
    },
    footer: {
      affiliate: 'Partnerský program',
      tos: 'Podmínky služby',
      privacy: 'Ochrana soukromí',
      close: 'Zavřít',
      localPersistence: 'Lokální ukládání (IndexedDB)',
      complianceEnforced: 'Ověření věku 18+',
    },
    hub: {
      title: 'Open-Weight Studio Hub',
      subtitle: 'Správa open-weight modelů, jednotného JWT přihlášení, MCP nástrojů, vlastních backendů a bezplatného hostingu.',
      zeroApiKeys: 'Bez API klíčů',
      tabModels: 'Modely a HF',
      tabJwt: 'JWT a přihlášení',
      tabMcp: 'MCP a BiFrost',
      tabBackends: 'Backendy',
      tabHosting: 'Hosting zdarma',
      openFullRegistry: 'Otevřít celý Registr',
    },
    registry: {
      title: 'Registr MCP nástrojů a AI videa',
      subtitle: 'Prozkoumejte OSINT nástroje, open-weight video enginy, adaptéry a bezplatná workflow nad endpointem /api/v10/mcp.',
      signInLive: 'Přihlásit pro živé testy',
      refresh: 'Obnovit',
      tabTools: 'MCP nástroje',
      tabVideoEngines: 'Video enginy',
      tabModels: 'Modely',
      tabProviders: 'Poskytovatelé',
      tabWorkflows: 'Workflow',
      tabVideoLab: 'Free Video Lab',
      runSmokeTest: 'Spustit Smoke Test',
      runTest: 'Spustit test',
      generateVideo: 'Vygenerovat AI video zdarma',
      enhancePrompt: 'Vylepšit prompt (zdarma)',
      downloadVideo: 'Stáhnout video',
      saveToGallery: 'Uložit do galerie',
      tryHfSpace: 'Nejdřív zkusit HF Gradio Space (reálný klip)',
      includeAudio: 'Přidat ambientní filmovou zvukovou stopu',
    },
  },
  de: {
    nav: { director: 'KI-Regisseur', studio: 'Studio', video: 'Video', gallery: 'Galerie', superpowers: 'KI-Werkzeuge', languageLabel: 'Sprache' },
    auth: { signIn: 'Anmelden', signUp: 'Registrieren', signOut: 'Abmelden', myCreations: 'Meine Kreationen', history: 'Verlauf', moderation: 'Moderation' },
    hero: { latestModel: 'Neuestes Modell:', generateFree: 'Kostenlos generieren', browseGallery: 'Galerie ansehen', capAgeGated: 'Nur 18+', capAgeGatedDesc: 'Altersprüfung', capNoSignup: 'Ohne Anmeldung', capNoSignupDesc: 'Sofort starten' },
    toolbar: { image: 'Bild', video: 'Video', flick: 'Flick', searchPlaceholder: 'Prompts suchen…', sortLikes: 'Beliebteste', sortRecent: 'Neueste', sortPopular: 'Trend', showing: 'Zeige', creations: 'Kreationen' },
    director: { projects: 'Projekte', projectLibrary: 'Projektbibliothek', newProject: 'Neu', duplicate: 'Duplizieren', delete: 'Löschen', confirm: 'Bestätigen', save: 'Speichern', saved: 'Gespeichert', autoSaved: 'Automatisch gespeichert', scenes: 'Szenen', total: 'gesamt', rendered: 'gerendert', renderTimeline: 'Timeline rendern', renderingTimeline: 'Rendert…', send: 'Senden', askPlaceholder: 'Beschreibe Szene, Kamerafahrt oder Storyboard…' },
    footer: { affiliate: 'Partnerprogramm', tos: 'Nutzungsbedingungen', privacy: 'Datenschutz', close: 'Schließen', localPersistence: 'Lokaler Speicher', complianceEnforced: '18+ Altersprüfung' },
  },
  es: {
    nav: { director: 'Director IA', studio: 'Estudio', video: 'Video', gallery: 'Galería', superpowers: 'Superpoderes IA', languageLabel: 'Idioma' },
    auth: { signIn: 'Iniciar sesión', signUp: 'Registrarse', signOut: 'Cerrar sesión', myCreations: 'Mis creaciones', history: 'Historial', moderation: 'Moderación' },
    hero: { latestModel: 'Último modelo:', generateFree: 'Generar gratis', browseGallery: 'Explorar galería', capNoSignup: 'Sin registro', capNoSignupDesc: 'Generación instantánea' },
    toolbar: { image: 'Imagen', video: 'Video', flick: 'Flick', searchPlaceholder: 'Buscar prompts…', sortLikes: 'Más votados', sortRecent: 'Recientes', sortPopular: 'Popular', showing: 'Mostrando', creations: 'creaciones' },
    director: { projects: 'Proyectos', projectLibrary: 'Biblioteca', newProject: 'Nuevo', duplicate: 'Duplicar', delete: 'Eliminar', confirm: 'Confirmar', save: 'Guardar', saved: 'Guardado', autoSaved: 'Autoguardado', scenes: 'escenas', total: 'total', rendered: 'renderizado', renderTimeline: 'Renderizar línea', renderingTimeline: 'Renderizando…', send: 'Enviar', askPlaceholder: 'Describe una escena, movimiento de cámara o guion…' },
    footer: { affiliate: 'Afiliados', tos: 'Términos', privacy: 'Privacidad', close: 'Cerrar', localPersistence: 'Guardado local', complianceEnforced: 'Cumplimiento 18+' },
  },
  fr: {
    nav: { director: 'Réalisateur IA', studio: 'Studio', video: 'Vidéo', gallery: 'Galerie', superpowers: 'Outils IA', languageLabel: 'Langue' },
    auth: { signIn: 'Connexion', signUp: 'Inscription', signOut: 'Déconnexion', myCreations: 'Mes créations', history: 'Historique', moderation: 'Modération' },
    hero: { latestModel: 'Dernier modèle :', generateFree: 'Générer gratuitement', browseGallery: 'Parcourir la galerie', capNoSignup: 'Sans inscription', capNoSignupDesc: 'Génération instantanée' },
    toolbar: { image: 'Image', video: 'Vidéo', flick: 'Flick', searchPlaceholder: 'Rechercher des prompts…', sortLikes: 'Plus aimés', sortRecent: 'Récents', sortPopular: 'Populaire', showing: 'Affichage', creations: 'créations' },
    director: { projects: 'Projets', projectLibrary: 'Bibliothèque', newProject: 'Nouveau', duplicate: 'Dupliquer', delete: 'Supprimer', confirm: 'Confirmer', save: 'Enregistrer', saved: 'Enregistré', autoSaved: 'Sauvegarde auto', scenes: 'scènes', total: 'total', rendered: 'rendu', renderTimeline: 'Rendre la timeline', renderingTimeline: 'Rendu en cours…', send: 'Envoyer', askPlaceholder: 'Décrivez une scène, caméra ou storyboard…' },
    footer: { affiliate: 'Affiliation', tos: 'Conditions', privacy: 'Confidentialité', close: 'Fermer', localPersistence: 'Stockage local', complianceEnforced: 'Vérification 18+' },
  },
  ru: {
    nav: { director: 'ИИ Режиссёр', studio: 'Студия', video: 'Видео', gallery: 'Галерея', superpowers: 'ИИ Функции', languageLabel: 'Язык' },
    auth: { signIn: 'Войти', signUp: 'Регистрация', signOut: 'Выйти', myCreations: 'Мои работы', history: 'История генераций', moderation: 'Модерация' },
    hero: { latestModel: 'Последняя модель:', generateFree: 'Создать бесплатно', browseGallery: 'Открыть галерею' },
    toolbar: { image: 'Фото', video: 'Видео', flick: 'Flick', searchPlaceholder: 'Поиск промптов…', sortLikes: 'По лайкам', sortRecent: 'Новые', sortPopular: 'Популярные', showing: 'Показано', creations: 'работ' },
    director: { projects: 'Проекты', projectLibrary: 'Библиотека проектов', newProject: 'Новый', duplicate: 'Дублировать', delete: 'Удалить', confirm: 'Подтвердить', save: 'Сохранить', saved: 'Сохранено', autoSaved: 'Автосохранение', scenes: 'сцен', total: 'всего', rendered: 'готово', renderTimeline: 'Рендер таймлайна', renderingTimeline: 'Рендеринг…', send: 'Отправить' },
    footer: { affiliate: 'Партнёрам', tos: 'Условия', privacy: 'Конфиденциальность', close: 'Закрыть', localPersistence: 'Локальное хранилище', complianceEnforced: 'Проверка 18+' },
  },
  ja: {
    nav: { director: 'AIディレクター', studio: 'スタジオ', video: '動画', gallery: 'ギャラリー', superpowers: 'AIツール', languageLabel: '言語' },
    auth: { signIn: 'ログイン', signUp: '登録', signOut: 'ログアウト', myCreations: 'マイ作品', history: '生成履歴', moderation: 'モデレーション' },
    hero: { latestModel: '最新モデル:', generateFree: '無料で生成', browseGallery: 'ギャラリーを見る' },
    toolbar: { image: '画像', video: '動画', flick: 'フリック', searchPlaceholder: 'プロンプトを検索…', sortLikes: 'いいね順', sortRecent: '新着', sortPopular: '人気', showing: '表示中', creations: '件' },
    director: { projects: 'プロジェクト', projectLibrary: 'プロジェクト一覧', newProject: '新規', duplicate: '複製', delete: '削除', confirm: '確認', save: '保存', saved: '保存済', autoSaved: '自動保存', scenes: 'シーン', total: '合計', rendered: '書出済', renderTimeline: 'タイムライン書出', renderingTimeline: '生成中…', send: '送信' },
    footer: { affiliate: 'アフィリエイト', tos: '利用規約', privacy: 'プライバシー', close: '閉じる', localPersistence: 'ローカル保存', complianceEnforced: '18+確認済' },
  },
  ko: {
    nav: { director: 'AI 디렉터', studio: '스튜디오', video: '비디오', gallery: '갤러리', superpowers: 'AI 도구', languageLabel: '언어' },
    auth: { signIn: '로그인', signUp: '회원가입', signOut: '로그아웃', myCreations: '내 작품', history: '생성 기록', moderation: '검토 대기열' },
    hero: { latestModel: '최신 모델:', generateFree: '무료 생성', browseGallery: '갤러리 보기' },
    toolbar: { image: '이미지', video: '비디오', flick: '플릭', searchPlaceholder: '프롬프트 검색…', sortLikes: '좋아요순', sortRecent: '최신순', sortPopular: '인기순', showing: '표시', creations: '개' },
    director: { projects: '프로젝트', projectLibrary: '프로젝트 라이브러리', newProject: '새로 만들기', duplicate: '복제', delete: '삭제', confirm: '확인', save: '저장', saved: '저장됨', autoSaved: '자동 저장됨', scenes: '장면', total: '총', rendered: '렌더링됨', renderTimeline: '타임라인 렌더링', renderingTimeline: '렌더링 중…', send: '전송' },
    footer: { affiliate: '제휴 프로그램', tos: '이용약관', privacy: '개인정보', close: '닫기', localPersistence: '로컬 저장', complianceEnforced: '18+ 준수' },
  },
  'zh-cn': {
    nav: { director: 'AI 导演', studio: '工作室', video: '视频', gallery: '图库', superpowers: 'AI 工具', languageLabel: '语言' },
    auth: { signIn: '登录', signUp: '注册', signOut: '退出登录', myCreations: '我的作品', history: '生成历史', moderation: '审核队列' },
    hero: { latestModel: '最新模型：', generateFree: '免费生成', browseGallery: '浏览图库' },
    toolbar: { image: '图片', video: '视频', flick: '动图', searchPlaceholder: '搜索提示词…', sortLikes: '最多点赞', sortRecent: '最新', sortPopular: '热门', showing: '显示', creations: '个作品' },
    director: { projects: '项目', projectLibrary: '项目库', newProject: '新建', duplicate: '复制', delete: '删除', confirm: '确认', save: '保存', saved: '已保存', autoSaved: '自动保存', scenes: '场景', total: '总计', rendered: '已渲染', renderTimeline: '渲染时间轴', renderingTimeline: '正在渲染…', send: '发送' },
    footer: { affiliate: '推广计划', tos: '服务条款', privacy: '隐私政策', close: '关闭', localPersistence: '本地持久化', complianceEnforced: '18+ 合规' },
  },
  'zh-tw': {
    nav: { director: 'AI 導演', studio: '工作室', video: '影片', gallery: '圖庫', superpowers: 'AI 工具', languageLabel: '語言' },
    auth: { signIn: '登入', signUp: '註冊', signOut: '登出', myCreations: '我的作品', history: '生成紀錄', moderation: '審核佇列' },
    hero: { latestModel: '最新模型：', generateFree: '免費生成', browseGallery: '瀏覽圖庫' },
    toolbar: { image: '圖片', video: '影片', flick: '動圖', searchPlaceholder: '搜尋提示詞…', sortLikes: '最多喜歡', sortRecent: '最新', sortPopular: '熱門', showing: '顯示', creations: '個作品' },
    director: { projects: '專案', projectLibrary: '專案庫', newProject: '新增', duplicate: '複製', delete: '刪除', confirm: '確認', save: '儲存', saved: '已儲存', autoSaved: '自動儲存', scenes: '場景', total: '總計', rendered: '已算圖', renderTimeline: '算圖時間軸', renderingTimeline: '算圖中…', send: '傳送' },
    footer: { affiliate: '推廣計畫', tos: '服務條款', privacy: '隱私權政策', close: '關閉', localPersistence: '本機儲存', complianceEnforced: '18+ 合規' },
  },
  it: {
    nav: { director: 'Regista IA', studio: 'Studio', video: 'Video', gallery: 'Galleria', superpowers: 'Strumenti IA', languageLabel: 'Lingua' },
    auth: { signIn: 'Accedi', signUp: 'Registrati', signOut: 'Esci', myCreations: 'Le mie creazioni', history: 'Cronologia', moderation: 'Moderazione' },
    toolbar: { image: 'Immagine', video: 'Video', flick: 'Flick', searchPlaceholder: 'Cerca prompt…', sortLikes: 'Più piaciuti', sortRecent: 'Recenti', sortPopular: 'Popolari', showing: 'Mostrando', creations: 'creazioni' },
    director: { projects: 'Progetti', projectLibrary: 'Libreria progetti', newProject: 'Nuovo', duplicate: 'Duplica', delete: 'Elimina', confirm: 'Conferma', save: 'Salva', saved: 'Salvato', autoSaved: 'Salvato', scenes: 'scene', total: 'totale', rendered: 'renderizzate', renderTimeline: 'Renderizza timeline', send: 'Invia' },
    footer: { affiliate: 'Affiliati', tos: 'Termini', privacy: 'Privacy', close: 'Chiudi' },
  },
  pt: {
    nav: { director: 'Diretor IA', studio: 'Estúdio', video: 'Vídeo', gallery: 'Galeria', superpowers: 'Recursos IA', languageLabel: 'Idioma' },
    auth: { signIn: 'Entrar', signUp: 'Cadastrar', signOut: 'Sair', myCreations: 'Minhas criações', history: 'Histórico', moderation: 'Moderação' },
    toolbar: { image: 'Imagem', video: 'Vídeo', flick: 'Flick', searchPlaceholder: 'Pesquisar prompts…', sortLikes: 'Mais curtidos', sortRecent: 'Recentes', sortPopular: 'Popular', showing: 'Mostrando', creations: 'criações' },
    director: { projects: 'Projetos', projectLibrary: 'Biblioteca', newProject: 'Novo', duplicate: 'Duplicar', delete: 'Excluir', confirm: 'Confirmar', save: 'Salvar', saved: 'Salvo', autoSaved: 'Salvo auto', scenes: 'cenas', total: 'total', rendered: 'renderizadas', renderTimeline: 'Renderizar timeline', send: 'Enviar' },
    footer: { affiliate: 'Afiliados', tos: 'Termos', privacy: 'Privacidade', close: 'Fechar' },
  },
  pl: {
    nav: { director: 'Reżyser AI', studio: 'Studio', video: 'Wideo', gallery: 'Galeria', superpowers: 'Narzędzia AI', languageLabel: 'Język' },
    auth: { signIn: 'Zaloguj się', signUp: 'Rejestracja', signOut: 'Wyloguj', myCreations: 'Moje prace', history: 'Historia', moderation: 'Moderacja' },
    toolbar: { image: 'Obraz', video: 'Wideo', flick: 'Flick', searchPlaceholder: 'Szukaj promptów…', sortLikes: 'Najpopularniejsze', sortRecent: 'Najnowsze', sortPopular: 'Trendy', showing: 'Pokazano', creations: 'prac' },
    director: { projects: 'Projekty', projectLibrary: 'Biblioteka projektów', newProject: 'Nowy', duplicate: 'Duplikuj', delete: 'Usuń', confirm: 'Potwierdź', save: 'Zapisz', saved: 'Zapisano', autoSaved: 'Autozapis', scenes: 'scen', total: 'łącznie', rendered: 'gotowe', renderTimeline: 'Renderuj oś', send: 'Wyślij' },
    footer: { affiliate: 'Program partnerski', tos: 'Regulamin', privacy: 'Prywatność', close: 'Zamknij' },
  },
  tr: {
    nav: { director: 'YZ Yönetmen', studio: 'Stüdyo', video: 'Video', gallery: 'Galeri', superpowers: 'YZ Araçları', languageLabel: 'Dil' },
    auth: { signIn: 'Giriş Yap', signUp: 'Kayıt Ol', signOut: 'Çıkış', myCreations: 'Çalışmalarım', history: 'Geçmiş', moderation: 'Moderasyon' },
    toolbar: { image: 'Görsel', video: 'Video', flick: 'Flick', searchPlaceholder: 'Prompt ara…', sortLikes: 'En beğenilen', sortRecent: 'Yeni', sortPopular: 'Popüler', showing: 'Gösterilen', creations: 'içerik' },
    director: { projects: 'Projeler', projectLibrary: 'Proje Kitaplığı', newProject: 'Yeni', duplicate: 'Kopyala', delete: 'Sil', confirm: 'Onayla', save: 'Kaydet', saved: 'Kaydedildi', autoSaved: 'Otomatik kayıt', scenes: 'sahne', total: 'toplam', rendered: 'oluşturuldu', renderTimeline: 'Zaman Çizelgesini İşle', send: 'Gönder' },
    footer: { affiliate: 'Ortaklık', tos: 'Koşullar', privacy: 'Gizlilik', close: 'Kapat' },
  },
  hi: {
    nav: { director: 'AI डायरेक्टर', studio: 'स्टूडियो', video: 'वीडियो', gallery: 'गैलरी', superpowers: 'AI टूल्स', languageLabel: 'भाषा' },
    auth: { signIn: 'साइन इन', signUp: 'साइन अप', signOut: 'साइन आउट', myCreations: 'मेरी कृतियाँ', history: 'इतिहास', moderation: 'मॉडरेशन' },
    toolbar: { image: 'इमेज', video: 'वीडियो', flick: 'फ्लिक', searchPlaceholder: 'प्रॉम्प्ट खोजें…', sortLikes: 'सर्वाधिक पसंद', sortRecent: 'नवीनतम', sortPopular: 'लोकप्रिय', showing: 'दिखा रहा है', creations: 'कृतियाँ' },
    director: { projects: 'प्रोजेक्ट्स', projectLibrary: 'प्रोजेक्ट लाइब्रेरी', newProject: 'नया', duplicate: 'डुप्लीकेट', delete: 'हटाएँ', confirm: 'पुष्टि करें', save: 'सेव', saved: 'सेव हुआ', autoSaved: 'ऑटो-सेव', scenes: 'दृश्य', total: 'कुल', rendered: 'रेंडर', renderTimeline: 'टाइमलाइन रेंडर करें', send: 'भेजें' },
    footer: { affiliate: 'एफ़िलिएट', tos: 'शर्तें', privacy: 'गोपनीयता', close: 'बंद करें' },
  },
  th: {
    nav: { director: 'ผู้กำกับ AI', studio: 'สตูดิโอ', video: 'วิดีโอ', gallery: 'แกลเลอรี', superpowers: 'เครื่องมือ AI', languageLabel: 'ภาษา' },
    auth: { signIn: 'เข้าสู่ระบบ', signUp: 'สมัครสมาชิก', signOut: 'ออกจากระบบ', myCreations: 'ผลงานของฉัน', history: 'ประวัติ', moderation: 'การตรวจสอบ' },
    toolbar: { image: 'รูปภาพ', video: 'วิดีโอ', flick: 'ฟลิก', searchPlaceholder: 'ค้นหาพรอมต์…', sortLikes: 'ถูกใจมากสุด', sortRecent: 'ล่าสุด', sortPopular: 'ยอดนิยม', showing: 'แสดง', creations: 'ผลงาน' },
    director: { projects: 'โปรเจกต์', projectLibrary: 'คลังโปรเจกต์', newProject: 'ใหม่', duplicate: 'ทำสำเนา', delete: 'ลบ', confirm: 'ยืนยัน', save: 'บันทึก', saved: 'บันทึกแล้ว', autoSaved: 'บันทึกอัตโนมัติ', scenes: 'ฉาก', total: 'รวม', rendered: 'เรนเดอร์แล้ว', renderTimeline: 'เรนเดอร์ไทม์ไลน์', send: 'ส่ง' },
    footer: { affiliate: 'พันธมิตร', tos: 'ข้อตกลง', privacy: 'ความเป็นส่วนตัว', close: 'ปิด' },
  },
  ms: {
    nav: { director: 'Pengarah AI', studio: 'Studio', video: 'Video', gallery: 'Galeri', superpowers: 'Alat AI', languageLabel: 'Bahasa' },
    auth: { signIn: 'Log Masuk', signUp: 'Daftar', signOut: 'Log Keluar', myCreations: 'Ciptaan Saya', history: 'Sejarah', moderation: 'Moderasi' },
    toolbar: { image: 'Imej', video: 'Video', flick: 'Flick', searchPlaceholder: 'Cari prompt…', sortLikes: 'Paling disukai', sortRecent: 'Terkini', sortPopular: 'Popular', showing: 'Memaparkan', creations: 'ciptaan' },
    director: { projects: 'Projek', projectLibrary: 'Pustaka Projek', newProject: 'Baharu', duplicate: 'Salin', delete: 'Padam', confirm: 'Sahkan', save: 'Simpan', saved: 'Disimpan', autoSaved: 'Simpan auto', scenes: 'babak', total: 'jumlah', rendered: 'dirender', renderTimeline: 'Render Garis Masa', send: 'Hantar' },
    footer: { affiliate: 'Afiliasi', tos: 'Terma', privacy: 'Privasi', close: 'Tutup' },
  },
};

export function getTranslations(langCode: string): TranslationBundle {
  const override = TRANSLATIONS[langCode];
  if (!override) return EN;
  return {
    nav: { ...EN.nav, ...override.nav },
    auth: { ...EN.auth, ...override.auth },
    hero: { ...EN.hero, ...override.hero },
    toolbar: { ...EN.toolbar, ...override.toolbar },
    director: { ...EN.director, ...override.director },
    footer: { ...EN.footer, ...override.footer },
    hub: { ...EN.hub, ...override.hub },
    registry: { ...EN.registry, ...override.registry },
  };
}

export function useTranslations(): TranslationBundle {
  const [selectedLang] = useLanguage();
  return getTranslations(selectedLang.code);
}
