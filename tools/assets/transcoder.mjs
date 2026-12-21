// The texture transcoder of three.js builds two kinds of small functions from text, which our security policy forbids.
// This replaces them by closures that do the same. A new version of the file that looks different stops the build.
import { readFileSync } from 'node:fs';

const folder = new URL('./', import.meta.resolve('three/addons/libs/basis/basis_transcoder.js'));
export const wasm = () => readFileSync(new URL('basis_transcoder.wasm', folder));

export function script() {
  let text = readFileSync(new URL('basis_transcoder.js', folder), 'utf8');
  const swap = (from, to, by) => {
    const start = text.indexOf(from), end = text.indexOf(to, start);
    if (start < 0 || end < 0 || text.indexOf(from, start + 1) >= 0) throw new Error(`The transcoder has changed, "${from.slice(0, 40)}" is not there once`);
    text = text.slice(0, start) + by + text.slice(end + to.length);
  };
  swap('let[args,invokerFnBody]=createJsInvoker(', 'newFunc(Function,args)(...closureArgs);', `var invokerFn=function(...given){
if(given.length!==argCount-2){throwBindingError("function "+humanName+" called with "+given.length+" arguments, expected "+(argCount-2))}
var destructors=needsDestructorStack?[]:null,self=isClassMethodFunc?[argTypes[1]["toWireType"](destructors,this)]:[];
var wired=given.map((value,i)=>argTypes[i+2]["toWireType"](destructors,value)),rv=cppInvokerFunc(cppTargetFunc,...self,...wired);
if(needsDestructorStack){runDestructors(destructors)}else{for(var i=isClassMethodFunc?1:2;i<argTypes.length;++i){if(argTypes[i].destructorFunction!==null){argTypes[i].destructorFunction(i===1?self[0]:wired[i-2])}}}
if(returns){return argTypes[0]["fromWireType"](rv)}};`);
  swap('params.push(functionBody);var invokerFunction=', 'newFunc(Function,params)(...args);', `var invokerFunction=function(obj,func,destructorsRef,args){
var at=args,values=types.map(type=>{var value=type["readValueFromPointer"](at);at+=type["argPackAdvance"];return value});
var rv=kind===1?new func(...values):func.call(...(kind===0?[obj]:[]),...values);
if(!retType.isVoid){return emval_returnValue(retType,destructorsRef,rv)}};`);
  if (text.includes('newFunc(Function')) throw new Error('The transcoder still builds functions from text');
  return text;
}
