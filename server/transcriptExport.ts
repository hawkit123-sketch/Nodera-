import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import {
  formatSrtTime,
  formatTime,
  type ProjectRecord,
} from '../src/types.ts';

export function buildTxtTranscript(project: ProjectRecord): string {
  const header = [
    `VoiceCraft Transcript: ${project.title}`,
    `Source: ${project.sourceFilename}`,
    `Duration: ${formatTime(project.duration)}`,
    `Language: ${project.language}`,
    `Detected speakers: ${project.speakers.length}`,
    '',
    '---',
    '',
  ];

  const speakerMap = new Map(project.speakers.map((s) => [s.id, s.customName || s.label]));
  const body =
    project.segments.length > 0
      ? project.segments.map(
          (seg) =>
            `[${formatTime(seg.start)} - ${formatTime(seg.end)}] ${speakerMap.get(seg.speakerId) || seg.speakerLabel}:\n${seg.text}`
        )
      : [project.fullTranscript || '(No spoken words detected)'];

  return [...header, ...body].join('\n\n');
}

export function buildSrtTranscript(project: ProjectRecord): string {
  const speakerMap = new Map(project.speakers.map((s) => [s.id, s.customName || s.label]));
  if (project.segments.length === 0) {
    return `1\n00:00:00,000 --> ${formatSrtTime(Math.max(1, project.duration))}\n${project.fullTranscript || ''}\n`;
  }
  return project.segments
    .map((seg, i) => {
      const spName = speakerMap.get(seg.speakerId) || seg.speakerLabel;
      const prefix = project.speakers.length > 1 ? `${spName}: ` : '';
      return `${i + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${prefix}${seg.text}`;
    })
    .join('\n\n')
    .concat('\n');
}

export async function buildDocxTranscript(project: ProjectRecord): Promise<Buffer> {
  const speakerMap = new Map(project.speakers.map((s) => [s.id, s.customName || s.label]));
  const children: Paragraph[] = [
    new Paragraph({
      text: project.title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Source: ${project.sourceFilename}  |  Duration: ${formatTime(project.duration)}  |  Language: ${project.language}  |  Speakers: ${project.speakers.length}`,
          color: '64748B',
          size: 20,
        }),
      ],
      spacing: { after: 280 },
    }),
  ];

  if (project.speakers.length > 0) {
    children.push(
      new Paragraph({
        text: 'Detected Speakers',
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 120, after: 100 },
      })
    );
    for (const sp of project.speakers) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${sp.customName || sp.label}`, bold: true, size: 22 }),
            new TextRun({
              text: ` — ${sp.voiceType} · ${sp.characteristics} · ${formatTime(sp.totalDuration)}`,
              color: '475569',
              size: 20,
            }),
          ],
          spacing: { after: 80 },
        })
      );
    }
  }

  children.push(
    new Paragraph({
      text: 'Transcript',
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 240, after: 140 },
    })
  );

  if (project.segments.length > 0) {
    for (const seg of project.segments) {
      const spName = speakerMap.get(seg.speakerId) || seg.speakerLabel;
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `[${formatTime(seg.start)} - ${formatTime(seg.end)}] `,
              color: '6366F1',
              size: 20,
            }),
            new TextRun({
              text: `${spName}: `,
              bold: true,
              size: 22,
            }),
            new TextRun({
              text: seg.text,
              size: 22,
            }),
          ],
          spacing: { after: 140 },
        })
      );
    }
  } else {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: project.fullTranscript || '', size: 22 })],
      })
    );
  }

  const doc = new Document({
    creator: 'VoiceCraft',
    title: project.title,
    sections: [{ children }],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
