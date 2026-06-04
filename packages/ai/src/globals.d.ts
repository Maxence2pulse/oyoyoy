// Declaration ambiante minimale pour `structuredClone`, disponible au runtime
// (Node >= 17, navigateurs modernes) mais absent de la lib `ES2022` configuree.
// @types/node n'etant pas installe, on declare uniquement la signature utilisee.
declare function structuredClone<T>(value: T): T;
