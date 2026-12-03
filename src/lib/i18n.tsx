import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ExperienceKind, ProjectType, Skill } from "./types";

export type Language = "fr" | "en";

const catalog = {
  fr: {
    header: {
      home: "Accueil",
      about: "À propos",
      skills: "Compétences",
      projects: "Projets",
      journey: "Parcours",
      contact: "Contact",
      downloadCv: "Télécharger mon CV",
      mainNavigation: "Navigation principale",
      mobileNavigation: "Navigation mobile",
      logoAlt: "Logo du portfolio",
      openMenu: "Ouvrir le menu",
      closeMenu: "Fermer le menu",
      language: "Langue du site",
      chooseFrench: "Afficher le site en français",
      chooseEnglish: "Afficher le site en anglais",
      switchToDark: "Activer le mode sombre",
      switchToLight: "Activer le mode clair",
    },
    footer: {
      backHome: "Retour à l'accueil",
      navigation: "Navigation",
      findMe: "Me retrouver",
      home: "Accueil",
      about: "À propos",
      skills: "Compétences",
      projects: "Mes projets",
      journey: "Mon parcours",
      cv: "Mon CV",
      contact: "Me contacter",
      phoneUnavailable: "Téléphone momentanément indisponible",
      linkedin: "LinkedIn — profil de Kadidiatou Souaré (s'ouvre dans un nouvel onglet)",
      rights: "Tous droits réservés.",
    },
    common: {
      loading: "Chargement…",
      close: "Fermer",
      pageNotFound: "Page introuvable",
      pageMissing: "Cette page n'existe pas ou a été déplacée.",
      retry: "Réessayer",
      returnHome: "Retour à l'accueil",
      errorTitle: "Cette page n'a pas pu se charger",
      errorDescription: "Une erreur est survenue. Vous pouvez réessayer ou revenir à l'accueil.",
      projectNotFound: "Projet introuvable",
      projectLoadError: "Ce projet n'a pas pu se charger.",
      allProjects: "Voir tous les projets",
      viewProject: "Voir le projet",
      noProjects: "Aucun projet dans cette catégorie pour le moment.",
      noAchievements: "Aucune réalisation n'est publiée pour le moment.",
    },
    home: {
      metaTitle: "Référente Digitale",
      metaDescription:
        "Découvrez le portfolio de Kadidiatou Souaré, Référente Digitale : stratégie, communication, design et création de contenu.",
      portfolioLabel: "Portfolio personnel",
      welcome: "Bienvenue dans mon univers digital.",
      heroPrefix: "Je suis",
      defaultJobTitle: "Référente Digitale",
      defaultTagline:
        "Créative et polyvalente, je m'intéresse aux multiples façons dont le digital peut donner vie aux idées.",
      defaultBio:
        "Je suis Référente Digitale junior et je développe mes compétences en stratégie, communication et création de contenu.",
      professionalStatus: {
        employed: "En poste",
        internship: "En stage",
        available: "Disponible",
        freelance: "Disponible en freelance",
      },
      discoverProjects: "Découvrir mes projets",
      contactMe: "Me contacter",
      scrollToDiscover: "Défiler pour découvrir",
      portraitAlt: "Portrait professionnel de",
      portraitCarousel: "Carrousel de portraits",
      previousPortrait: "Portrait précédent",
      nextPortrait: "Portrait suivant",
      portraitSlide: "Afficher le portrait {number}",
      imagePlaceholder: "Visuel à ajouter",
      projectImagePrefix: "Visuel du projet",
      signature: "Digital",
      aboutEyebrow: "À propos",
      aboutTitle: "Qui suis-je ?",
      aboutLead: "Un profil junior, curieux et tourné vers le digital.",
      aboutPlaceholder:
        "Présentation personnelle à compléter. Cet espace accueillera quelques mots sur mon parcours, mes motivations et ma manière d’aborder les projets digitaux.",
      knowMore: "En savoir plus sur moi",
      skillsEyebrow: "Compétences",
      skillsTitle: "Mes compétences au service du digital",
      skillsDescription:
        "Je développe des compétences complémentaires qui me permettent d'intervenir sur différentes étapes d'un projet numérique, de la réflexion stratégique à la création visuelle, en passant par la communication et le développement web.",
      moreSkills: "+ {count} compétences",
      allSkills: "Toutes mes compétences",
      toolsEyebrow: "Outils",
      toolsTitle: "Les outils que j'utilise",
      toolsDescription:
        "Je m'appuie sur différents outils numériques pour concevoir, organiser, communiquer et réaliser mes projets.",
      seeTools: "Voir les {count} outils",
      projectsEyebrow: "Projets",
      projectsTitle: "Mes projets",
      allProjects: "Tous les projets",
      teamProject: "Projet académique collectif",
      welcomeProject: "Welcome",
      projectsPlaceholder:
        "Les fiches de mes projets académiques et personnels seront ajoutées ici.",
      journeyEyebrow: "Parcours",
      journeyTitle: "Formations, certifications & expériences",
      fullJourney: "Voir le parcours complet",
      journeyPlaceholder:
        "Les informations sur mes formations et expériences seront bientôt disponibles.",
      contactEyebrow: "Contact",
      contactTitle: "Travaillons ensemble",
      contactDescription: "Une opportunité, un projet ou une idée à partager ? Écrivez-moi.",
      socialsPlaceholder: "Réseaux sociaux à ajouter.",
    },
    about: {
      metaTitle: "À propos",
      metaDescription: "Mon parcours, ma vision du digital, mes valeurs et mes objectifs.",
      eyebrow: "À propos",
      introFallback:
        "Référente Digitale, passionnée par le numérique, la stratégie digitale et la création visuelle. Mon parcours associe informatique, créativité et communication.",
      journeyTitle: "Mon parcours",
      journeyFallback:
        "Mon parcours s'est construit progressivement autour de l'informatique et du numérique.\n\nAprès un DUT en Développement Web et Mobile et une Licence 3 en Génie Informatique, j'ai poursuivi mon apprentissage avec une formation en Référent Digital à Orange Digital Center.\n\nCes formations m'ont permis d'enrichir mes connaissances et de développer une vision plus globale des projets numériques. À travers mes projets académiques, j'ai également exploré plusieurs domaines : stratégie digitale, communication, gestion de projets, design graphique et création de contenu.",
      visionTitle: "Ma vision du digital",
      visionFallback:
        "Pour moi, le digital ne se limite pas aux outils et aux technologies. C'est un véritable levier de communication, de créativité et d'innovation.\n\nJe considère qu'un projet digital réussi doit répondre à un besoin réel, transmettre un message clair et offrir une expérience cohérente à son public.",
      motivationTitle: "Ma motivation",
      motivationFallback:
        "Ce qui me motive dans le digital, c'est sa diversité et son évolution permanente. J'aime apprendre, expérimenter, découvrir de nouvelles méthodes et transformer des idées en réalisations concrètes.\n\nChaque projet est pour moi une occasion de développer ma créativité, de renforcer mes compétences et de relever de nouveaux défis.",
      valuesTitle: "Mes valeurs",
      valuesFallback:
        "• Créativité : imaginer des idées et explorer de nouvelles approches.\n• Curiosité : apprendre continuellement et rester ouverte aux évolutions du numérique.\n• Engagement : m'investir sérieusement dans chaque projet.\n• Adaptabilité : savoir évoluer face aux besoins et aux changements.",
      goalsTitle: "Mes objectifs",
      goalsFallback:
        "Mon objectif est de continuer à développer mes compétences et de construire progressivement mon expérience dans le domaine du digital.\n\nJe souhaite mettre mes connaissances et ma créativité au service de projets enrichissants, contribuer à des initiatives innovantes et évoluer professionnellement.\n\nJe suis ouverte aux opportunités de stage, d'emploi et de collaboration freelance.",
      contact: "Me contacter",
      portraitPrefix: "Portrait de",
    },
    skills: {
      metaTitle: "Compétences et outils",
      metaDescription:
        "Compétences en stratégie digitale, création visuelle, audiovisuel, gestion de projets et développement web, et outils numériques utilisés.",
      eyebrow: "Compétences",
      title: "Mes compétences au service du digital",
      description:
        "Je développe des compétences complémentaires qui me permettent d'intervenir sur différentes étapes d'un projet numérique, de la réflexion stratégique à la création visuelle, en passant par la communication et le développement web.",
      toolsEyebrow: "Outils",
      toolsTitle: "Les outils que j'utilise",
      toolsDescription:
        "Je m'appuie sur différents outils numériques pour concevoir, organiser, communiquer et réaliser mes projets.",
    },
    achievements: {
      metaTitle: "Réalisations",
      metaDescription: "Découvrez mes affiches et créations graphiques.",
      intro:
        "À travers ces exercices réalisés durant ma formation, j'ai travaillé sur l'observation, la reproduction et la maîtrise des éléments graphiques, notamment la composition, la typographie, les formes et les couleurs.",
      posters: "Reproductions d'affiches",
      logos: "Reproductions de logos",
      posterAlt: "Reproduction d'affiche",
      logoAlt: "Reproduction de logo",
      enlarge: "Agrandir",
      showMore: "Voir plus",
      showLess: "Voir moins",
    },
    journey: {
      metaTitle: "Parcours",
      metaDescription: "De l'informatique au digital : mes formations et certifications.",
      eyebrow: "Parcours",
      title: "Mon parcours",
      intro:
        "De l'informatique au digital : les étapes qui construisent mon profil et nourrissent ma passion pour le numérique.",
      education: "Formations",
      certifications: "Certifications",
      experience: "Expérience professionnelle",
      internship: "Stage",
      freelance: "Mission freelance",
      academic: "Projet académique",
      responsibility: "Responsabilité & activité",
    },
    projects: {
      metaTitle: "Projets",
      metaDescription:
        "Mes réalisations : identités visuelles, communication digitale, montage vidéo et projets académiques.",
      eyebrow: "Projets",
      title: "Mes réalisations",
      description: "Projets académiques, personnels, collectifs et professionnels.",
      all: "Tous",
      empty: "Aucun projet dans cette catégorie pour le moment.",
      filterLabel: "Filtrer par catégorie",
    },
    projectDetail: {
      metaFallback: "Découvrez le projet {title}.",
      notFound: "Projet introuvable",
      allProjects: "Tous les projets",
      type: "Type",
      category: "Catégorie",
      period: "Période",
      tools: "Outils",
      presentation: "Présentation",
      context: "Contexte",
      problem: "Problématique",
      objectives: "Objectifs",
      role: "Rôle et responsabilités",
      approach: "Démarche de réalisation",
      achievements: "Réalisations",
      results: "Résultats",
      empty: "La présentation détaillée de ce projet sera bientôt disponible.",
      external: "Voir le projet en ligne",
      gallery: "Galerie",
      similar: "Projets similaires",
      setaneAria: "Clip Setane",
      setaneVideo: "Voir le clip sur YouTube",
    },
    contact: {
      metaTitle: "Contact",
      metaDescription: "Une opportunité, un projet ou une idée à partager ? Écrivez-moi.",
      eyebrow: "CONTACT",
      titleLead: "Travaillons",
      titleAccent: "ensemble",
      description:
        "Une opportunité, un projet ou une idée à partager ? Écrivez-moi. Je serai ravie d'échanger avec vous et de découvrir vos propositions de collaboration.",
      email: "E-mail",
      phone: "Téléphone",
      phoneUnavailable: "Le numéro de téléphone est momentanément indisponible.",
      professionalNetwork: "Réseau professionnel",
      linkedinHeading: "Retrouvez-moi sur LinkedIn",
      linkedinAria: "LinkedIn — profil de Kadidiatou Souaré (s'ouvre dans un nouvel onglet)",
      fullName: "Nom complet",
      name: "Nom",
      emailAddress: "Adresse e-mail",
      subject: "Sujet",
      message: "Message",
      sentTitle: "Merci pour votre message !",
      sentDescription: "Il a bien été envoyé. Je vous répondrai dans les meilleurs délais.",
      sendAnother: "Envoyer un autre message",
      sending: "Envoi en cours…",
      send: "Envoyer le message",
      loading: "Chargement…",
      cooldown:
        "Vous venez d'envoyer un message. Merci de patienter une minute avant d'en envoyer un autre.",
      unavailable: "L'envoi est indisponible : la configuration Supabase n'est pas renseignée.",
      rateLimited: "Trop de messages envoyés récemment. Merci de réessayer dans quelques minutes.",
      failed: "L'envoi a échoué. Vérifiez votre connexion et réessayez.",
      validation: {
        nameMin: "Indiquez votre nom (2 caractères minimum).",
        nameMax: "Nom trop long (100 caractères maximum).",
        emailMax: "Adresse trop longue.",
        emailInvalid: "Adresse e-mail invalide.",
        subjectMin: "Indiquez un sujet.",
        subjectMax: "Sujet trop long (150 caractères maximum).",
        messageMin: "Votre message doit contenir au moins 10 caractères.",
        messageMax: "Message trop long (5000 caractères maximum).",
      },
    },
    cv: {
      metaTitle: "CV",
      metaDescription: "Consultez et téléchargez le CV de Kadidiatou Souaré, Référente Digitale.",
      possessiveTitle: "Mon",
      eyebrow: "CV",
      title: "Mon CV",
      description:
        "Retrouvez mon parcours académique, mes compétences et mes expériences à travers mon CV.",
      show: "Afficher mon CV",
      hide: "Masquer mon CV",
      download: "Télécharger mon CV",
      contact: "Me contacter",
      loading: "Chargement du CV…",
      error: "Le CV ne peut pas être chargé pour le moment.",
      unavailable: "Mon CV n'est pas disponible pour le moment.",
      previewTitle: "Aperçu du CV de Kadidiatou Souaré",
    },
    types: {
      project: {
        academique: "Académique",
        personnel: "Personnel",
        collectif: "Collectif",
        professionnel: "Professionnel",
      },
      experience: {
        experience: "Expérience professionnelle",
        stage: "Stage",
        freelance: "Mission freelance",
        academique: "Projet académique",
        responsabilite: "Responsabilité & activité",
      },
      achievement: {
        Affiche: "Poster",
        Logo: "Logo",
      },
      skillCategories: {
        "Stratégie et communication digitale": "Digital Strategy and Communication",
        "Design graphique et identité visuelle": "Graphic Design and Visual Identity",
        "Audiovisuel et création multimédia": "Audiovisual and Multimedia",
        "Gestion et organisation de projets": "Project Management and Coordination",
        "Informatique et développement web": "IT and Web Development",
        Outils: "Tools",
      },
      skills: {
        "Stratégie digitale": "Digital strategy",
        "Communication digitale": "Digital communication",
        "Élaboration de stratégie de communication": "Communication strategy development",
        "Community management": "Community management",
        "Gestion des réseaux sociaux": "Social media management",
        "Élaboration de ligne éditoriale": "Editorial planning",
        "Création de contenu": "Content creation",
        "Planification de publications": "Content scheduling",
        "Design graphique": "Graphic design",
        "Branding et identité visuelle": "Branding and visual identity",
        "Création de logos": "Logo design",
        "Création de supports de communication": "Communication material design",
        "Mise en page et composition graphique": "Layout and graphic composition",
        "Montage vidéo": "Video editing",
        "Réalisation de contenus audiovisuels": "Audiovisual content production",
        "Gestion de projets digitaux": "Digital project management",
        "Planification et coordination de projets": "Project planning and coordination",
        "Organisation et suivi des tâches": "Task organization and tracking",
        "Travail collaboratif": "Collaborative work",
        "Développement web": "Web development",
        "Intégration web": "Web integration",
        "Notions de conception et gestion de bases de données":
          "Database design and management fundamentals",
      },
    },
    metadata: {
      siteTitle: "Kadidiatou Souaré — Référente Digitale",
      siteDescription:
        "Portfolio de Kadidiatou Souaré, Référente Digitale : projets, compétences, parcours et contact.",
    },
  },
  en: {
    header: {
      home: "Home",
      about: "About",
      skills: "Skills",
      projects: "Projects",
      journey: "Background",
      contact: "Contact",
      downloadCv: "Download my CV",
      mainNavigation: "Main navigation",
      mobileNavigation: "Mobile navigation",
      logoAlt: "Portfolio logo",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      language: "Site language",
      chooseFrench: "View the site in French",
      chooseEnglish: "View the site in English",
      switchToDark: "Switch to dark mode",
      switchToLight: "Switch to light mode",
    },
    footer: {
      backHome: "Back to home",
      navigation: "Navigation",
      findMe: "Find me",
      home: "Home",
      about: "About",
      skills: "Skills",
      projects: "My projects",
      journey: "My background",
      cv: "My CV",
      contact: "Get in touch",
      phoneUnavailable: "Phone number temporarily unavailable",
      linkedin: "LinkedIn — Kadidiatou Souaré's profile (opens in a new tab)",
      rights: "All rights reserved.",
    },
    common: {
      loading: "Loading…",
      close: "Close",
      pageNotFound: "Page not found",
      pageMissing: "This page does not exist or has been moved.",
      retry: "Try again",
      returnHome: "Back to home",
      errorTitle: "This page could not be loaded",
      errorDescription: "Something went wrong. You can try again or return to the home page.",
      projectNotFound: "Project not found",
      projectLoadError: "This project could not be loaded.",
      allProjects: "See all projects",
      viewProject: "View project",
      noProjects: "There are no projects in this category yet.",
      noAchievements: "There are no published works yet.",
    },
    home: {
      metaTitle: "Digital Project Coordinator",
      metaDescription:
        "Explore Kadidiatou Souaré's portfolio: digital strategy, communication, design and content creation.",
      portfolioLabel: "Personal portfolio",
      welcome: "Welcome to my digital world.",
      heroPrefix: "I'm",
      defaultJobTitle: "Digital Project Coordinator",
      defaultTagline:
        "Creative and versatile, I explore the many ways digital media can bring ideas to life.",
      defaultBio:
        "I am a junior digital project coordinator developing my skills in strategy, communication and content creation.",
      professionalStatus: {
        employed: "Employed",
        internship: "On an internship",
        available: "Available",
        freelance: "Available for freelance work",
      },
      discoverProjects: "Explore my projects",
      contactMe: "Get in touch",
      scrollToDiscover: "Scroll to discover",
      portraitAlt: "Professional portrait of",
      portraitCarousel: "Portrait carousel",
      previousPortrait: "Previous portrait",
      nextPortrait: "Next portrait",
      portraitSlide: "Show portrait {number}",
      imagePlaceholder: "Image coming soon",
      projectImagePrefix: "Project image",
      signature: "Digital",
      aboutEyebrow: "About",
      aboutTitle: "Who am I?",
      aboutLead: "A curious junior profile with a passion for the digital world.",
      aboutPlaceholder:
        "Personal introduction coming soon. This space will share a little about my background, motivations and approach to digital projects.",
      knowMore: "Learn more about me",
      skillsEyebrow: "Skills",
      skillsTitle: "My skills for digital projects",
      skillsDescription:
        "I am developing complementary skills that let me contribute to every stage of a digital project, from strategic thinking to visual creation, communication and web development.",
      moreSkills: "+ {count} more skills",
      allSkills: "All my skills",
      toolsEyebrow: "Tools",
      toolsTitle: "Tools I use",
      toolsDescription:
        "I use a range of digital tools to design, organize, communicate and deliver my projects.",
      seeTools: "See all {count} tools",
      projectsEyebrow: "Projects",
      projectsTitle: "My projects",
      allProjects: "All projects",
      teamProject: "Collaborative academic project",
      welcomeProject: "Welcome",
      projectsPlaceholder: "My academic and personal project case studies will be added here.",
      journeyEyebrow: "Background",
      journeyTitle: "Education, certifications & experience",
      fullJourney: "View my full background",
      journeyPlaceholder: "Information about my education and experience will be available soon.",
      contactEyebrow: "Contact",
      contactTitle: "Let's work together",
      contactDescription: "Have an opportunity, a project or an idea to share? Get in touch.",
      socialsPlaceholder: "Social links coming soon.",
    },
    about: {
      metaTitle: "About",
      metaDescription: "My background, vision for digital, values and goals.",
      eyebrow: "About",
      introFallback:
        "A digital project coordinator passionate about technology, digital strategy and visual creation. My background brings together IT, creativity and communication.",
      journeyTitle: "My background",
      journeyFallback:
        "My journey has gradually taken shape around IT and the digital world.\n\nAfter a university diploma in Web and Mobile Development and a third-year degree in Computer Engineering, I continued learning through a Digital Project Coordinator program at Orange Digital Center.\n\nThese programs expanded my knowledge and gave me a broader perspective on digital projects. Through academic projects, I have also explored digital strategy, communication, project management, graphic design and content creation.",
      visionTitle: "My vision of digital",
      visionFallback:
        "To me, digital is about more than tools and technology. It is a powerful driver of communication, creativity and innovation.\n\nA successful digital project should address a real need, communicate a clear message and offer a coherent experience to its audience.",
      motivationTitle: "What motivates me",
      motivationFallback:
        "I am drawn to the diversity of the digital world and its constant evolution. I enjoy learning, experimenting, discovering new methods and turning ideas into tangible work.\n\nEvery project is an opportunity to develop my creativity, strengthen my skills and take on new challenges.",
      valuesTitle: "My values",
      valuesFallback:
        "• Creativity: imagining ideas and exploring new approaches.\n• Curiosity: learning continuously and staying open to change in the digital world.\n• Commitment: giving every project my full attention.\n• Adaptability: responding to changing needs and circumstances.",
      goalsTitle: "My goals",
      goalsFallback:
        "My goal is to keep developing my skills and gradually build my experience in the digital field.\n\nI want to put my knowledge and creativity to work on meaningful projects, contribute to innovative initiatives and grow professionally.\n\nI am open to internship, employment and freelance opportunities.",
      contact: "Get in touch",
      portraitPrefix: "Portrait of",
    },
    skills: {
      metaTitle: "Skills and tools",
      metaDescription:
        "Skills in digital strategy, visual design, audiovisual production, project management and web development, plus the digital tools I use.",
      eyebrow: "Skills",
      title: "My skills for digital projects",
      description:
        "I am developing complementary skills that let me contribute to every stage of a digital project, from strategic thinking to visual creation, communication and web development.",
      toolsEyebrow: "Tools",
      toolsTitle: "Tools I use",
      toolsDescription:
        "I use a range of digital tools to design, organize, communicate and deliver my projects.",
    },
    achievements: {
      metaTitle: "Selected work",
      metaDescription: "Explore my posters and graphic design work.",
      intro:
        "Through these exercises during my training, I practised observing, recreating and mastering graphic elements, including composition, typography, shapes and colour.",
      posters: "Poster recreations",
      logos: "Logo recreations",
      posterAlt: "Poster recreation",
      logoAlt: "Logo recreation",
      enlarge: "Enlarge",
      showMore: "Show more",
      showLess: "Show less",
    },
    journey: {
      metaTitle: "Background",
      metaDescription: "From IT to digital: my education and certifications.",
      eyebrow: "Background",
      title: "My background",
      intro:
        "From IT to digital: the experiences that shape my profile and fuel my passion for technology.",
      education: "Education",
      certifications: "Certifications",
      experience: "Professional experience",
      internship: "Internship",
      freelance: "Freelance work",
      academic: "Academic project",
      responsibility: "Leadership & activities",
    },
    projects: {
      metaTitle: "Projects",
      metaDescription:
        "My work across visual identity, digital communication, video editing and academic projects.",
      eyebrow: "Projects",
      title: "Selected work",
      description: "Academic, personal, collaborative and professional projects.",
      all: "All",
      empty: "There are no projects in this category yet.",
      filterLabel: "Filter by category",
    },
    projectDetail: {
      metaFallback: "Discover the {title} project.",
      notFound: "Project not found",
      allProjects: "All projects",
      type: "Type",
      category: "Category",
      period: "Period",
      tools: "Tools",
      presentation: "Overview",
      context: "Context",
      problem: "Challenge",
      objectives: "Objectives",
      role: "Role and responsibilities",
      approach: "Approach",
      achievements: "Deliverables",
      results: "Results",
      empty: "A detailed presentation of this project will be available soon.",
      external: "View project online",
      gallery: "Gallery",
      similar: "Related projects",
      setaneAria: "Setane music video",
      setaneVideo: "Watch the music video on YouTube",
    },
    contact: {
      metaTitle: "Contact",
      metaDescription: "Have an opportunity, a project or an idea to share? Get in touch.",
      eyebrow: "CONTACT",
      titleLead: "Let's work",
      titleAccent: "together",
      description:
        "Have an opportunity, a project or an idea to share? Get in touch. I would be happy to talk and hear about your ideas for collaboration.",
      email: "Email",
      phone: "Phone",
      phoneUnavailable: "The phone number is temporarily unavailable.",
      professionalNetwork: "Professional network",
      linkedinHeading: "Connect with me on LinkedIn",
      linkedinAria: "LinkedIn — Kadidiatou Souaré's profile (opens in a new tab)",
      fullName: "Full name",
      name: "Name",
      emailAddress: "Email address",
      subject: "Subject",
      message: "Message",
      sentTitle: "Thank you for your message!",
      sentDescription: "Your message has been sent. I will get back to you as soon as possible.",
      sendAnother: "Send another message",
      sending: "Sending…",
      send: "Send message",
      loading: "Loading…",
      cooldown: "You just sent a message. Please wait one minute before sending another.",
      unavailable: "Sending is unavailable because Supabase has not been configured.",
      rateLimited: "Too many messages were sent recently. Please try again in a few minutes.",
      failed: "Your message could not be sent. Check your connection and try again.",
      validation: {
        nameMin: "Please enter your name (at least 2 characters).",
        nameMax: "Name is too long (100 characters maximum).",
        emailMax: "Email address is too long.",
        emailInvalid: "Invalid email address.",
        subjectMin: "Please enter a subject.",
        subjectMax: "Subject is too long (150 characters maximum).",
        messageMin: "Your message must contain at least 10 characters.",
        messageMax: "Message is too long (5000 characters maximum).",
      },
    },
    cv: {
      metaTitle: "CV",
      metaDescription: "View and download Kadidiatou Souaré's CV.",
      possessiveTitle: "My",
      eyebrow: "CV",
      title: "My CV",
      description: "Explore my education, skills and experience in my CV.",
      show: "View my CV",
      hide: "Hide my CV",
      download: "Download my CV",
      contact: "Get in touch",
      loading: "Loading CV…",
      error: "The CV cannot be loaded right now.",
      unavailable: "My CV is not available at the moment.",
      previewTitle: "Kadidiatou Souaré's CV preview",
    },
    types: {
      project: {
        academique: "Academic",
        personnel: "Personal",
        collectif: "Collaborative",
        professionnel: "Professional",
      },
      experience: {
        experience: "Professional experience",
        stage: "Internship",
        freelance: "Freelance work",
        academique: "Academic project",
        responsabilite: "Leadership & activities",
      },
      achievement: {
        Affiche: "Poster",
        Logo: "Logo",
      },
      skillCategories: {
        "Stratégie et communication digitale": "Digital Strategy and Communication",
        "Design graphique et identité visuelle": "Graphic Design and Visual Identity",
        "Audiovisuel et création multimédia": "Audiovisual and Multimedia",
        "Gestion et organisation de projets": "Project Management and Coordination",
        "Informatique et développement web": "IT and Web Development",
        Outils: "Tools",
      },
      skills: {
        "Stratégie digitale": "Digital strategy",
        "Communication digitale": "Digital communication",
        "Élaboration de stratégie de communication": "Communication strategy development",
        "Community management": "Community management",
        "Gestion des réseaux sociaux": "Social media management",
        "Élaboration de ligne éditoriale": "Editorial planning",
        "Création de contenu": "Content creation",
        "Planification de publications": "Content scheduling",
        "Design graphique": "Graphic design",
        "Branding et identité visuelle": "Branding and visual identity",
        "Création de logos": "Logo design",
        "Création de supports de communication": "Communication material design",
        "Mise en page et composition graphique": "Layout and graphic composition",
        "Montage vidéo": "Video editing",
        "Réalisation de contenus audiovisuels": "Audiovisual content production",
        "Gestion de projets digitaux": "Digital project management",
        "Planification et coordination de projets": "Project planning and coordination",
        "Organisation et suivi des tâches": "Task organization and tracking",
        "Travail collaboratif": "Collaborative work",
        "Développement web": "Web development",
        "Intégration web": "Web integration",
        "Notions de conception et gestion de bases de données":
          "Database design and management fundamentals",
      },
    },
    metadata: {
      siteTitle: "Kadidiatou Souaré — Digital Project Coordinator",
      siteDescription: "Kadidiatou Souaré's portfolio: projects, skills, background and contact.",
    },
  },
} as const;

type Widen<T> = T extends string ? string : T extends object ? { [K in keyof T]: Widen<T[K]> } : T;
type Catalog = Widen<typeof catalog.fr>;
type I18nValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: Catalog;
};

const LanguageContext = createContext<I18nValue | null>(null);
const STORAGE_KEY = "portfolio-language";

function isLanguage(value: string | null): value is Language {
  return value === "fr" || value === "en";
}

export function LanguageProvider({
  children,
  isAdmin = false,
}: {
  children: ReactNode;
  isAdmin?: boolean;
}) {
  const [language, updateLanguage] = useState<Language>("fr");
  const setLanguage = useCallback((next: Language) => updateLanguage(next), []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isLanguage(saved)) updateLanguage(saved);
    } catch (error) {
      console.warn("[i18n] Could not restore the saved language.", error);
    }
  }, []);

  useEffect(() => {
    const documentLanguage = isAdmin ? "fr" : language;
    document.documentElement.lang = documentLanguage;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch (error) {
      console.warn("[i18n] Could not persist the selected language.", error);
    }
  }, [language, isAdmin]);

  const activeLanguage = isAdmin ? "fr" : language;
  const value = useMemo<I18nValue>(
    () => ({ language: activeLanguage, setLanguage, t: catalog[activeLanguage] }),
    [activeLanguage, setLanguage],
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useI18n must be used within LanguageProvider.");
  return context;
}

export function localizedText(
  french: string | null | undefined,
  english: string | null | undefined,
  language: Language,
): string {
  if (language === "en" && english?.trim()) return english;
  return french ?? "";
}

export function projectTypeLabel(type: ProjectType, language: Language): string {
  return catalog[language].types.project[type];
}

export function experienceKindLabel(kind: ExperienceKind, language: Language): string {
  return catalog[language].types.experience[kind];
}

export function skillCategoryLabel(category: string, language: Language): string {
  if (language === "fr") return category;
  const translated =
    catalog.en.types.skillCategories[category as keyof Catalog["types"]["skillCategories"]];
  return translated ?? category;
}

export function skillNameLabel(name: string, language: Language): string {
  if (language === "fr") return name;
  const translated = catalog.en.types.skills[name as keyof Catalog["types"]["skills"]];
  return translated ?? name;
}

export function localizeSkill(skill: Skill, language: Language) {
  return {
    ...skill,
    category: localizedText(
      skill.category,
      skill.category_en || skillCategoryLabel(skill.category, language),
      language,
    ),
    name: localizedText(
      skill.name,
      skill.name_en || skillNameLabel(skill.name, language),
      language,
    ),
    description: localizedText(skill.description, skill.description_en, language) || null,
  };
}

export function useLocalizedMeta(title: string, description: string, image?: string | null) {
  useEffect(() => {
    const brandedTitle = title.includes("Kadidiatou Souaré")
      ? title
      : `${title} — Kadidiatou Souaré`;
    document.title = brandedTitle;
    const setMeta = (attribute: "name" | "property", key: string, content: string) => {
      let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute(attribute, key);
        document.head.appendChild(tag);
      }
      tag.content = content;
    };
    setMeta("name", "description", description);
    setMeta("property", "og:title", brandedTitle);
    setMeta("property", "og:description", description);
    setMeta("name", "twitter:title", brandedTitle);
    setMeta("name", "twitter:description", description);
    if (image) {
      setMeta("property", "og:image", image);
      setMeta("name", "twitter:image", image);
    }
  }, [title, description, image]);
}
