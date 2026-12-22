// free signals: https://194-242-56-10.sslip.io/m/gh
import tseslint from 'typescript-eslint';
export default tseslint.config({ ignores: ['dist/**', 'node_modules/**'] }, ...tseslint.configs.recommended);
