use serde::Serialize;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TemplateInfo {
    pub id: String,
    pub name: String,
    pub description: String,
    pub requires: Vec<Requirement>,
}

/// Something a template needs from the TeX distribution: a file to
/// look up (as `kpsewhich` does) and the package that ships it.
#[derive(Serialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct Requirement {
    pub file: &'static str,
    pub package: &'static str,
}

pub struct Template {
    pub id: &'static str,
    pub name: &'static str,
    pub description: &'static str,
    /// (path, content) pairs created for a new project.
    pub files: &'static [(&'static str, &'static str)],
    /// Publisher classes (and their fonts) come from the TeX
    /// distribution, not the app: nothing is bundled.
    pub requires: &'static [Requirement],
}

/// A sample entry the paper templates cite, so the first compile
/// shows a working bibliography.
const SAMPLE_BIB: &str = r"@article{knuth84,
  author = {Knuth, Donald E.},
  title = {Literate Programming},
  journal = {The Computer Journal},
  year = {1984},
  volume = {27},
  number = {2},
  pages = {97--111},
}
";

/// Our poster style for tikzposter. The poster template ships it, and
/// Draft talk or poster writes it into a project that lacks it.
const POSTER_STYLE: &str = r"% Scholarkit's poster style for tikzposter: a header band in one color,
% white blocks with a rule under each title, and a QR code in the header.
%
%   \usepackage{scholarkit-poster}
%   \postercolor{petrol}            % rust, plum, petrol, slate, ochre or ink
%   \posterevent{EARLI 2026, Utrecht}
%   \posterqr{https://doi.org/10.1234/abcd}
\NeedsTeXFormat{LaTeX2e}
\ProvidesPackage{scholarkit-poster}[2026/12/11 Scholarkit poster style]
\RequirePackage{xcolor}
\RequirePackage{qrcode}
% Scalable math fonts, for math at poster sizes.
\RequirePackage{lmodern}
\RequirePackage[scaled]{helvet}
\renewcommand{\familydefault}{\sfdefault}
\tikzposterlatexaffectionproofoff

\definecolor{sk-rust}{HTML}{9A4A1C}
\definecolor{sk-plum}{HTML}{623E64}
\definecolor{sk-petrol}{HTML}{0F5B62}
\definecolor{sk-slate}{HTML}{34508A}
\definecolor{sk-ochre}{HTML}{8A6414}
\definecolor{sk-ink}{HTML}{26232A}
\colorlet{sk-accent}{sk-rust}
\newcommand{\postercolor}[1]{\colorlet{sk-accent}{sk-#1}\usecolorstyle{Scholarkit}}

\definecolorstyle{Scholarkit}{}{%
  \colorlet{backgroundcolor}{white}
  \colorlet{framecolor}{white}
  \colorlet{titlefgcolor}{white}
  \colorlet{titlebgcolor}{sk-accent}
  \colorlet{blocktitlebgcolor}{white}
  \colorlet{blocktitlefgcolor}{sk-accent}
  \colorlet{blockbodybgcolor}{white}
  \colorlet{blockbodyfgcolor}{black!85}
  \colorlet{innerblocktitlebgcolor}{sk-accent!10}
  \colorlet{innerblocktitlefgcolor}{black}
  \colorlet{innerblockbodybgcolor}{sk-accent!10}
  \colorlet{innerblockbodyfgcolor}{black}
  \colorlet{notefgcolor}{black}
  \colorlet{notebgcolor}{sk-accent!10}
  \colorlet{notefrcolor}{sk-accent!10}
}
\usecolorstyle{Scholarkit}
\usebackgroundstyle{Empty}

% The header: a full-width band, the title and authors on the left, the QR code on the right.
\definetitlestyle{Scholarkit}{
  width=\paperwidth, roundedcorners=0, linewidth=0pt, innersep=2.5cm,
  titletotopverticalspace=0mm, titletoblockverticalspace=2cm,
  titlegraphictotitledistance=0pt
}{
  \fill[titlebgcolor] (\titleposleft,\titleposbottom) rectangle (\titleposright,\titlepostop);
}
\usetitlestyle{Scholarkit}

% The title wraps: tikzposter puts it in a box that doesn't.
\renewcommand{\title}[1]{\gdef\@title{#1}}
% Sizes in the header follow the paper's shorter side: 80pt on A0.
\newlength{\sk@side}
\AtBeginDocument{%
  \ifdim\paperwidth<\paperheight
    \setlength{\sk@side}{\paperwidth}%
  \else
    \setlength{\sk@side}{\paperheight}%
  \fi
}
\newcommand{\sk@size}[2]{%
  \fontsize{\strip@pt\dimexpr#1\sk@side\relax}{\strip@pt\dimexpr#2\sk@side\relax}\selectfont
}

\def\sk@event{}
\def\sk@qr{}
\newcommand{\posterevent}[1]{\def\sk@event{#1}}
\newcommand{\posterqr}[1]{\def\sk@qr{#1}}

\newlength{\sk@titlewidth}
\settitle{%
  \setlength{\sk@titlewidth}{\linewidth}%
  \ifx\sk@qr\@empty\else\setlength{\sk@titlewidth}{0.78\linewidth}\fi
  \begin{minipage}[t]{\sk@titlewidth}
    \raggedright
    {\sk@size{0.0335}{0.039}\bfseries\color{titlefgcolor}\@title\par}
    \vspace{0.6em}
    {\sk@size{0.015}{0.0185}\bfseries\color{titlefgcolor}\@author\par}
    \vspace{0.3em}
    {\sk@size{0.0117}{0.015}\color{titlefgcolor}\@institute\par}
    \ifx\sk@event\@empty\else
      {\sk@size{0.0117}{0.015}\color{titlefgcolor!80}\sk@event\par}
    \fi
  \end{minipage}%
  \ifx\sk@qr\@empty\else
    \hfill
    \colorbox{white}{%
      \begin{minipage}[t]{0.107\sk@side}
        \centering
        \qrcode[height=0.095\sk@side,level=M]{\sk@qr}\par
        \vspace{0.3em}
        {\sk@size{0.0084}{0.01}\color{black}Scan to read it online\par}
      \end{minipage}%
    }%
  \fi
}

% Blocks: the title in the poster's color with a rule under it, no frame.
\defineblockstyle{Scholarkit}{
  titlewidthscale=1, bodywidthscale=1, titleleft,
  titleoffsetx=0pt, titleoffsety=0pt, bodyoffsetx=0mm, bodyoffsety=0mm,
  bodyverticalshift=0mm, roundedcorners=0, linewidth=0pt,
  titleinnersep=8mm, bodyinnersep=8mm
}{
  \ifBlockHasTitle
    \draw[draw=blocktitlefgcolor, line width=4pt]
      ([yshift=2mm]blockbody.north west) -- ([yshift=2mm]blockbody.north east);
  \fi
}
\useblockstyle{Scholarkit}

% tikzposter reads its layout options (margin=, colspace=…) itself: LaTeX
% would warn that nothing used them.
\let\@unusedoptionlist\@empty
\endinput
";

/// The browser build reads this table from this file's source
/// (src/lib/templates.ts, tested in templates.test.ts): keep to the
/// shapes used here, raw strings for file contents.
pub const TEMPLATES: [Template; 10] = [
    Template {
        id: "blank",
        name: "No template",
        description: "An empty project folder.",
        files: &[],
        requires: &[],
    },
    Template {
        id: "article",
        name: "Article",
        description: "A clean article with sections, math, and a bibliography.",
        files: &[
            (
                "main.tex",
                r"\documentclass[11pt]{article}

\usepackage[T1]{fontenc}
\usepackage{amsmath}
\usepackage{graphicx}
\usepackage{hyperref}

\title{Untitled Article}
\author{}
\date{}

\begin{document}

\maketitle

\section{Introduction}

Write here, and cite sources like this~\cite{knuth84}.

\section{Conclusion}

\bibliographystyle{plain}
\bibliography{references}

\end{document}
",
            ),
            ("references.bib", SAMPLE_BIB),
        ],
        requires: &[],
    },
    Template {
        id: "report",
        name: "Report",
        description: "A structured report with a title page, abstract, and chapters.",
        files: &[
            (
                "main.tex",
                r"\documentclass[11pt]{report}

\usepackage[T1]{fontenc}
\usepackage{amsmath}
\usepackage{graphicx}
\usepackage{hyperref}

\title{Untitled Report}
\author{}
\date{}

\begin{document}

\maketitle

\begin{abstract}
Summarize the report in a few sentences.
\end{abstract}

\tableofcontents

\chapter{Introduction}

Write here.

\chapter{Conclusion}

\end{document}
",
            ),
        ],
        requires: &[],
    },
    Template {
        id: "beamer",
        name: "Presentation",
        description: "A Beamer slide deck with a title slide and section frames.",
        files: &[
            (
                "main.tex",
                r"\documentclass{beamer}

\usepackage[T1]{fontenc}

\title{Untitled Presentation}
\author{}
\date{}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Outline}
  \tableofcontents
\end{frame}

\section{Introduction}

\begin{frame}{Introduction}
  Write here.
\end{frame}

\section{Conclusion}

\begin{frame}{Conclusion}
  Summarize your findings.
\end{frame}

\end{document}
",
            ),
        ],
        requires: &[],
    },
    Template {
        id: "poster",
        name: "Poster",
        description: "A conference poster in three columns, with a QR code to your paper.",
        files: &[
            (
                "main.tex",
                r"\documentclass[25pt, a0paper, portrait, margin=0mm, innermargin=25mm, blockverticalspace=15mm, colspace=20mm]{tikzposter}

\usepackage[T1]{fontenc}
\usepackage{graphicx}
\usepackage{booktabs}
\usepackage{scholarkit-poster}

\postercolor{plum}
\title{Title of the poster, in one or two lines}
\author{Your name, co-authors}
\institute{Your institution}
\posterevent{Conference name, place, date}
% A QR code that opens your paper, a preprint or your site:
\posterqr{https://doi.org/10.1234/abcd}

\begin{document}

\maketitle

\begin{columns}
  \column{0.33}
  \block{Background}{
    What the room already knows, and what is still unknown. Two or three
    sentences: people read a poster standing up~\cite{knuth84}.

    \vspace{1em}
    \innerblock{}{Your question, in one line.}
  }
  \block{Method}{
    \begin{enumerate}
      \item Who or what you studied
      \item What you did
      \item How you analyzed it
    \end{enumerate}
  }

  \column{0.34}
  \block{Results}{
    The one result people should remember, as a figure or a short table.

    \vspace{1em}
    \begin{center}
      \begin{tabular}{lr}
        \toprule
        Condition & Outcome \\
        \midrule
        Baseline & \\
        \textbf{Ours} & \\
        \bottomrule
      \end{tabular}
    \end{center}
  }

  \column{0.33}
  \block{Conclusions}{
    \begin{enumerate}
      \item The main finding, in one sentence
      \item What it means
      \item What comes next
    \end{enumerate}
  }
  \block{References}{
    \renewcommand{\section}[2]{}
    \bibliographystyle{plain}
    \bibliography{references}
  }
\end{columns}

\end{document}
",
            ),
            ("scholarkit-poster.sty", POSTER_STYLE),
            ("references.bib", SAMPLE_BIB),
        ],
        requires: &[
            Requirement {
                file: "tikzposter",
                package: "tikzposter",
            },
            Requirement {
                file: "qrcode",
                package: "qrcode",
            },
        ],
    },
    Template {
        id: "thesis",
        name: "Thesis",
        description: "A thesis with chapters in separate files and a title page.",
        files: &[
            (
                "main.tex",
                r"\documentclass[11pt]{report}

\usepackage[T1]{fontenc}
\usepackage{amsmath}
\usepackage{graphicx}
\usepackage{hyperref}

\title{Untitled Thesis}
\author{}
\date{}

\begin{document}

\maketitle

\begin{abstract}
Summarize the thesis in a few sentences.
\end{abstract}

\tableofcontents

\input{chapters/introduction}
\input{chapters/conclusion}

\end{document}
",
            ),
            (
                "chapters/introduction.tex",
                r"\chapter{Introduction}

Write here.
",
            ),
            (
                "chapters/conclusion.tex",
                r"\chapter{Conclusion}

Summarize your findings.
",
            ),
        ],
        requires: &[],
    },
    Template {
        id: "acm",
        name: "ACM",
        description: "An ACM conference paper (acmart, sigconf); switch to acmsmall and others in the class options.",
        files: &[
            (
                "main.tex",
                r"\documentclass[sigconf]{acmart}

\begin{document}

\title{Untitled Paper}

\author{Author Name}
\affiliation{%
  \institution{Institution}
  \city{City}
  \country{Country}}
\email{author@example.com}

\begin{abstract}
Summarize the paper in a few sentences.
\end{abstract}

\keywords{keyword, keyword}

\maketitle

\section{Introduction}

Write here, and cite sources like this~\cite{knuth84}.

\section{Conclusion}

\bibliographystyle{ACM-Reference-Format}
\bibliography{references}

\end{document}
",
            ),
            ("references.bib", SAMPLE_BIB),
        ],
        requires: &[
            Requirement {
                file: "acmart",
                package: "acmart",
            },
            Requirement {
                file: "libertine",
                package: "libertine",
            },
            Requirement {
                file: "zi4",
                package: "inconsolata",
            },
            Requirement {
                file: "newtxmath",
                package: "newtx",
            },
        ],
    },
    Template {
        id: "ieee",
        name: "IEEE",
        description: "An IEEE conference paper (IEEEtran); use the journal option for transactions.",
        files: &[
            (
                "main.tex",
                r"\documentclass[conference]{IEEEtran}

\usepackage{amsmath}
\usepackage{graphicx}
\usepackage{cite}

\begin{document}

\title{Untitled Paper}

\author{\IEEEauthorblockN{Author Name}
\IEEEauthorblockA{Institution\\
City, Country\\
author@example.com}}

\maketitle

\begin{abstract}
Summarize the paper in a few sentences.
\end{abstract}

\begin{IEEEkeywords}
keyword, keyword
\end{IEEEkeywords}

\section{Introduction}

Write here, and cite sources like this~\cite{knuth84}.

\section{Conclusion}

\bibliographystyle{IEEEtran}
\bibliography{references}

\end{document}
",
            ),
            ("references.bib", SAMPLE_BIB),
        ],
        requires: &[
            Requirement {
                file: "IEEEtran",
                package: "ieeetran",
            },
        ],
    },
    Template {
        id: "lncs",
        name: "Springer LNCS",
        description: "A Springer Lecture Notes in Computer Science paper (llncs).",
        files: &[
            (
                "main.tex",
                r"\documentclass[runningheads]{llncs}

\usepackage[T1]{fontenc}
\usepackage{graphicx}

\begin{document}

\title{Untitled Paper}

\author{Author Name}
\authorrunning{A. Name}
\institute{Institution, City, Country\\
\email{author@example.com}}

\maketitle

\begin{abstract}
Summarize the paper in a few sentences.

\keywords{keyword \and keyword}
\end{abstract}

\section{Introduction}

Write here, and cite sources like this~\cite{knuth84}.

\section{Conclusion}

\bibliographystyle{splncs04}
\bibliography{references}

\end{document}
",
            ),
            ("references.bib", SAMPLE_BIB),
        ],
        requires: &[
            Requirement {
                file: "llncs",
                package: "llncs",
            },
        ],
    },
    Template {
        id: "elsevier",
        name: "Elsevier",
        description: "An Elsevier journal submission (elsarticle).",
        files: &[
            (
                "main.tex",
                r"\documentclass[preprint,12pt]{elsarticle}

\usepackage{amsmath}
\usepackage{graphicx}

\journal{Journal Name}

\begin{document}

\begin{frontmatter}

\title{Untitled Paper}

\author[inst1]{Author Name}
\ead{author@example.com}
\affiliation[inst1]{organization={Institution},
  city={City},
  country={Country}}

\begin{abstract}
Summarize the paper in a few sentences.
\end{abstract}

\begin{keyword}
keyword \sep keyword
\end{keyword}

\end{frontmatter}

\section{Introduction}

Write here, and cite sources like this~\cite{knuth84}.

\section{Conclusion}

\bibliographystyle{elsarticle-num}
\bibliography{references}

\end{document}
",
            ),
            ("references.bib", SAMPLE_BIB),
        ],
        requires: &[
            Requirement {
                file: "elsarticle",
                package: "elsarticle",
            },
        ],
    },
];

pub fn find(template_id: &str) -> Option<&'static Template> {
    TEMPLATES.iter().find(|t| t.id == template_id)
}

pub fn infos() -> Vec<TemplateInfo> {
    TEMPLATES
        .iter()
        .map(|t| TemplateInfo {
            id: t.id.to_string(),
            name: t.name.to_string(),
            description: t.description.to_string(),
            requires: t.requires.to_vec(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_unique() {
        let mut ids: Vec<_> = TEMPLATES.iter().map(|t| t.id).collect();
        ids.sort();
        ids.dedup();
        assert_eq!(ids.len(), TEMPLATES.len());
    }

    #[test]
    fn paper_templates_load_the_class_they_require() {
        for t in TEMPLATES.iter().filter(|t| !t.requires.is_empty()) {
            let main = t
                .files
                .iter()
                .find(|(path, _)| *path == "main.tex")
                .unwrap()
                .1;
            let class = t.requires[0].file;
            assert!(
                main.lines()
                    .next()
                    .unwrap()
                    .ends_with(&format!("{{{class}}}")),
                "{} should load {class}",
                t.id
            );
            assert!(t.files.iter().any(|(path, _)| *path == "references.bib"));
        }
    }
}
