import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { api, describeError } from "@/lib/api";
import { errors } from "@/copy/errors";

interface AccountUser {id:string;display_name:string;kind:string}
interface AuthStatus {setup_required:boolean;user:AccountUser|null;oidc:boolean;public_url:string;instance?:string}
export const useAccountsStore=defineStore("accounts",()=>{
 const status=ref<AuthStatus|null>(null);
 const error=ref("");
 async function load():Promise<void>{try{status.value=await api.authStatus<AuthStatus>();error.value=""}catch(cause){error.value=describeError(cause, errors.common.unknown)}}
 async function signOut():Promise<void>{try{await api.signOut()}catch(cause){error.value=describeError(cause, errors.common.unknown);return}window.location.assign("/")}
 // Empty for the default instance, which needs no label.
 const instance=computed(()=>{const name=status.value?.instance||"";return name==="archie"?"":name});
 return {status,error,instance,load,signOut};
});

export function passkeysAvailable(publicURL:string):boolean{
 if (!window.isSecureContext || !window.PublicKeyCredential) return false;
 try{const url=new URL(publicURL);return url.origin===window.location.origin && (url.protocol==="https:"||url.hostname==="localhost")}catch{return false}
}

// WebAuthn JSON conversion is native in current browsers. These conversions
// preserve support for browsers that implement credentials but not JSON helpers.
function decode(value:string):ArrayBuffer{
 const bytes=Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));return bytes.buffer;
}
function encode(value:ArrayBuffer|null):string|null{
 if(value===null)return null;
 return btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
export async function usePasskey(registration:boolean,name=""):Promise<void>{
 const options=await api.beginPasskey<{publicKey:Record<string,unknown>}>(registration);
 const key=options.publicKey;
 key.challenge=decode(key.challenge as string);
 if(registration){const user=key.user as Record<string,unknown>;user.id=decode(user.id as string)}
 for(const list of ["excludeCredentials","allowCredentials"]){for(const entry of (key[list] as {id:string|ArrayBuffer}[]|undefined)??[]){entry.id=decode(entry.id as string)}}
 const credential=(registration?await navigator.credentials.create({publicKey:key as unknown as PublicKeyCredentialCreationOptions}):await navigator.credentials.get({publicKey:key as unknown as PublicKeyCredentialRequestOptions})) as PublicKeyCredential|null;
 if(!credential)throw new Error(errors.accounts.passkey.noneSelected);
 await api.finishPasskey(registration,credentialJSON(credential),name);
}

function credentialJSON(credential:PublicKeyCredential){
 const response=credential.response;
 const common={clientDataJSON:encode(response.clientDataJSON)};
 const data=response instanceof AuthenticatorAttestationResponse?{...common,attestationObject:encode(response.attestationObject),transports:response.getTransports()}:{...common,authenticatorData:encode((response as AuthenticatorAssertionResponse).authenticatorData),signature:encode((response as AuthenticatorAssertionResponse).signature),userHandle:encode((response as AuthenticatorAssertionResponse).userHandle)};
 return {id:credential.id,rawId:encode(credential.rawId),type:credential.type,response:data,clientExtensionResults:credential.getClientExtensionResults(),authenticatorAttachment:credential.authenticatorAttachment};
}

/** Has the signed-in person's authenticator sign the challenge in options, and returns the assertion as the server reads it. */
export async function getAssertion(options:{publicKey:Record<string,unknown>}):Promise<unknown>{
 const key=options.publicKey;
 key.challenge=decode(key.challenge as string);
 for(const entry of (key.allowCredentials as {id:string|ArrayBuffer}[]|undefined)??[]){entry.id=decode(entry.id as string)}
 const credential=await navigator.credentials.get({publicKey:key as unknown as PublicKeyCredentialRequestOptions}) as PublicKeyCredential|null;
 if(!credential)throw new Error(errors.accounts.passkey.noneSelected);
 return credentialJSON(credential);
}
