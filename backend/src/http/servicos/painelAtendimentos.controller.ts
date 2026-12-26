import { Body, Controller, Get, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { PainelAtendimentosUsecase } from "src/@modules/servicos/atendimentos/atendimentos.usecases";
import { PainelConversasUsecase } from "src/@modules/servicos/conversas/painelConversas.usecase";
import { VincularPrestadorUsecase } from "src/@modules/servicos/pedidos/vincularPrestador.usecase";

/** O que a equipe faz dentro de um pedido: conversar, ler as conversas e vincular um prestador. */
@Controller("servicos/painel/pedidos/:uuid")
export class PainelAtendimentosController {
  constructor(
    readonly atendimentos: PainelAtendimentosUsecase,
    readonly conversas: PainelConversasUsecase,
    readonly vinculo: VincularPrestadorUsecase,
  ) {}

  @Get("prestadores-disponiveis")
  async disponiveis(@Req() req: any, @Param("uuid") uuid: string, @Query("busca") busca: unknown, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.vinculo.disponiveis(req.companyUuid, uuid, busca) });
  }

  @Post("vincular")
  async vincular(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.vinculo.execute(req.companyUuid, req.userUuid, uuid, body) });
  }

  @Get("conversas/:conversaUuid/mensagens")
  async mensagensDaConversa(@Req() req: any, @Param("uuid") uuid: string, @Param("conversaUuid") conversaUuid: string, @Query("antesDe") antesDe: unknown, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.conversas.mensagens(req.companyUuid, uuid, conversaUuid, antesDe) });
  }

  @Get("atendimentos")
  async listar(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.atendimentos.listar(req.companyUuid, uuid) });
  }

  @Post("atendimentos")
  async iniciar(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    return res.status(201).json({ success: true, data: await this.atendimentos.iniciar(req.companyUuid, req.userUuid, uuid, body) });
  }

  @Get("atendimentos/:atendimentoUuid/mensagens")
  async mensagens(@Req() req: any, @Param("uuid") uuid: string, @Param("atendimentoUuid") at: string, @Query("antesDe") antesDe: unknown, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.atendimentos.mensagens(req.companyUuid, uuid, at, antesDe) });
  }

  @Post("atendimentos/:atendimentoUuid/mensagens")
  async enviar(@Req() req: any, @Param("uuid") uuid: string, @Param("atendimentoUuid") at: string, @Body() body: any, @Res() res: Response) {
    return res.status(201).json({ success: true, data: await this.atendimentos.enviar(req.companyUuid, req.userUuid, uuid, at, body) });
  }

  @Post("atendimentos/:atendimentoUuid/lidas")
  async lidas(@Req() req: any, @Param("uuid") uuid: string, @Param("atendimentoUuid") at: string, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.atendimentos.lidas(req.companyUuid, uuid, at) });
  }
}
