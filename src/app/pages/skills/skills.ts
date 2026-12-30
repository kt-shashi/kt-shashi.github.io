import { Component } from '@angular/core';
import { skills } from '../../data/portfolio.data';

@Component({
  selector: 'app-skills',
  templateUrl: './skills.html',
  styleUrl: './skills.scss',
})
export class SkillsPage {
  readonly skills = skills.map((group) => ({
    name: group.name,
    items: group.items.map((item) => {
      const [name, level] = item.split(' — ');
      return { name, level };
    }),
  }));
}
