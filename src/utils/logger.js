import chalk from 'chalk';

export const logger = {
  info: (msg) => console.log(chalk.blue('ℹ ') + msg),
  success: (msg) => console.log(chalk.green('✔ ') + chalk.bold(msg)),
  warn: (msg) => console.log(chalk.yellow('⚠ ') + msg),
  error: (msg) => console.log(chalk.red('✖ ') + chalk.bold(msg)),
  
  stage: (num, title, subtitle) => {
    console.log('\n' + chalk.magenta.bold(`================================================================`));
    console.log(chalk.magenta.bold(` STAGE ${num}: ${title.toUpperCase()}`));
    if (subtitle) console.log(chalk.gray(` ${subtitle}`));
    console.log(chalk.magenta.bold(`================================================================`));
  },
  
  divider: () => console.log(chalk.gray('----------------------------------------------------------------')),
  
  step: (name, detail) => {
    console.log(chalk.cyan(`  → ${name}: `) + chalk.white(detail));
  },
  
  bullet: (msg) => console.log(chalk.gray('  • ') + msg),
  
  highlight: (msg) => chalk.yellow.bold(msg),
  bold: (msg) => chalk.bold(msg),
  dim: (msg) => chalk.dim(msg)
};
