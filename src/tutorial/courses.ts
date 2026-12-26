import { presets } from '../rider/pose';
import type { Mode } from '../sim/play';

const courses = {
  basics: 'lesson', dive: 'dive', landing: 'free', formation: 'formation', defense: 'contest',
  watch: 'contest', rescue: 'rescue', night: 'night', report: 'eltuval', battle: 'resson'
} as const;

export type Course = keyof typeof courses | `bond-${number}`;
export const bondCourse = (index: number): Course => `bond-${index}`;
export const courseIds = [...Object.keys(courses) as Course[], ...presets.map((_, i) => bondCourse(i))];

export function courseMode(course: Course): Mode {
  return course in courses ? courses[course as keyof typeof courses] : 'contest';
}

export function courseRider(course: Course, rider: number) {
  if (course.startsWith('bond-')) return Number(course.slice(5));
  return course === 'landing' || course === 'formation' || course === 'dive' ? rider : 0;
}
