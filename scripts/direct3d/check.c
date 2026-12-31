// Links and draws every program in a file made by capture.mjs through ANGLE on
// Direct3D 11, as Chrome on Windows does. See README.md beside this file.
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef void* P; typedef unsigned U;
static HMODULE E,G;
#define EGL(r,n,...) r (WINAPI*n)(__VA_ARGS__)=(void*)GetProcAddress(E,#n)
#define GLF(r,n,...) r (WINAPI*n)(__VA_ARGS__)=(void*)GetProcAddress(G,#n); if(!n){printf("no %s\n",#n);return 2;}
static char* rd(FILE*f){int n; if(fread(&n,4,1,f)!=1)return 0; char*s=malloc(n+1); fread(s,1,n,f); s[n]=0; return s;}
int main(int c,char**v){ setvbuf(stdout,0,_IONBF,0);
 E=LoadLibraryA("libEGL.dll");G=LoadLibraryA("libGLESv2.dll"); if(!E||!G){printf("dll %lu\n",GetLastError());return 1;}
 EGL(P,eglGetPlatformDisplayEXT,U,P,const int*); EGL(P,eglGetProcAddress,const char*); if(!eglGetPlatformDisplayEXT) eglGetPlatformDisplayEXT=(void*)eglGetProcAddress("eglGetPlatformDisplayEXT");
 EGL(int,eglInitialize,P,int*,int*); EGL(int,eglChooseConfig,P,const int*,P*,int,int*); EGL(P,eglCreateContext,P,P,P,const int*); EGL(P,eglCreatePbufferSurface,P,P,const int*); EGL(int,eglMakeCurrent,P,P,P,P); EGL(int,eglGetError,void); EGL(int,eglBindAPI,U);
 int da[]={0x3203,0x3208,0x3038}; P d=eglGetPlatformDisplayEXT(0x3202,0,da); int a,b; if(!eglInitialize(d,&a,&b)){printf("init %x\n",eglGetError());return 1;} eglBindAPI(0x30A0);
 int ca[]={0x3040,0x40,0x3033,1,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3025,24,0x3038}; P cf;int n; if(!eglChooseConfig(d,ca,&cf,1,&n)||!n){printf("cfg\n");return 1;}
 int xa[]={0x3098,3,0x3038}; P x=eglCreateContext(d,cf,0,xa); int sa[]={0x3057,16,0x3056,16,0x3038}; P s=eglCreatePbufferSurface(d,cf,sa); if(!eglMakeCurrent(d,s,s,x)){printf("cur %x\n",eglGetError());return 1;}
 GLF(const char*,glGetString,U) GLF(U,glCreateShader,U) GLF(void,glShaderSource,U,int,const char**,const int*) GLF(void,glCompileShader,U) GLF(void,glGetShaderiv,U,U,int*) GLF(void,glGetShaderInfoLog,U,int,int*,char*) GLF(U,glCreateProgram,void) GLF(void,glAttachShader,U,U) GLF(void,glLinkProgram,U) GLF(void,glGetProgramiv,U,U,int*) GLF(void,glGetProgramInfoLog,U,int,int*,char*) GLF(void,glUseProgram,U) GLF(void,glDrawArrays,U,int,int) GLF(U,glGetError,void) GLF(void,glDeleteProgram,U)
 GLF(void,glGetActiveUniform,U,U,int,int*,int*,U*,char*) GLF(int,glGetUniformLocation,U,const char*) GLF(void,glUniform1i,int,int) GLF(void,glFinish,void) GLF(void,glUniform1iv,int,int,const int*)
 GLF(U,glGetUniformBlockIndex,U,const char*)
 printf("%s | %s\n",glGetString(0x1F01),glGetString(0x1F02));
 FILE*f=fopen(v[1],"rb"); int from=c>2?atoi(v[2]):0, i=0,bad=0,ok=0; char log[6000]; char*vs,*fs;
 while((vs=rd(f))&&(fs=rd(f))){ if(i++<from)continue; U q=glCreateProgram(); int st,fail=0; const char*w[2]={vs,fs}; for(int k=0;k<2;k++){U h=glCreateShader(k?0x8B30:0x8B31); glShaderSource(h,1,&w[k],0); glCompileShader(h); glGetShaderiv(h,0x8B81,&st); if(!st){glGetShaderInfoLog(h,6000,0,log);printf("#%d COMPILE %d %.900s\n",i-1,k,log);fail=1;} glAttachShader(q,h);}
  if(!fail){ glLinkProgram(q); glGetProgramiv(q,0x8B82,&st); if(!st){glGetProgramInfoLog(q,6000,0,log);printf("#%d LINK %.1500s\n",i-1,log);fail=1;} }
  if(!fail){ glUseProgram(q); int cnt; glGetProgramiv(q,0x8B86,&cnt); int unit2=0,unitC=8,unitS=10,unit3=14,unitA=15; for(int k=0;k<cnt;k++){int sz;U ty;char nm[200];glGetActiveUniform(q,k,200,0,&sz,&ty,nm); int l=glGetUniformLocation(q,nm),*u=0,z=0; if(ty==0x8B60)u=&unitC; else if(ty==0x8B62)u=&unitS; else if(ty==0x8B5F)u=&unit3; else if(ty==0x8DC1)u=&unitA; else if(ty==0x8B5E)u=&z; if(u){int t[32];for(int m=0;m<sz&&m<32;m++)t[m]=*u;glUniform1iv(l,sz,t);} } (void)unit2;
   while(glGetError()); glDrawArrays(4,0,3); U e=glGetError(); if(e){printf("#%d DRAW %x\n",i-1,e);fail=1;} }
  bad+=fail; ok+=!fail; printf("%s",fail?"x":"."); glDeleteProgram(q); free(vs);free(fs);
 } glFinish(); printf("\n%d ok, %d bad\n",ok,bad); return bad!=0; }
